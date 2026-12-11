import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { closePool, query } from '../src/db.js';
import { resetTestDatabase } from './reset-db.js';

let app: FastifyInstance;

const EMAIL = {
  ownerA: 'owner.a@example.com',
  ownerB: 'owner.b@example.com',
  tenant: 'tenant.a@example.com',
  admin: 'operator@example.com',
};

const PASSWORD = 'BrightRoom123!';
const tokens: Record<string, string> = {};

function tokenFor(name: string): string {
  const token = tokens[name];
  if (!token) throw new Error(`Test setup did not create a token for ${name}`);
  return token;
}
const state: {
  listingId?: string;
  pendingListingId?: string;
  rejectedListingId?: string;
  roomA1?: string;
  roomA2?: string;
  bookingId?: string;
} = {};

async function call(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
    headers?: Record<string, string>;
    payload?: Buffer | string;
  } = {},
) {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body && !headers['content-type']) headers['content-type'] = 'application/json';
  const response = await app.inject({
    method: options.method ?? 'GET',
    url: path,
    headers,
    payload: (options.payload ?? (options.body ? JSON.stringify(options.body) : undefined)) as never,
  });
  return { status: response.statusCode, body: response.body ? safeJson(response.body) : null };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function latestOtp(email: string): Promise<string> {
  const rows = await query<{ body: string }>(
    'select body from mail_outbox where lower(to_email) = lower($1) order by created_at desc limit 1',
    [email],
  );
  const match = rows[0]?.body.match(/(\d{6})/);
  if (!match?.[1]) throw new Error(`No OTP for ${email}`);
  return match[1];
}

async function signUpAndVerify(email: string, name: string, role: 'tenant' | 'owner') {
  const signup = await call('/api/auth/signup', {
    method: 'POST',
    body: { email, fullName: name, password: PASSWORD, role },
  });
  expect(signup.status).toBe(200);
  const code = await latestOtp(email);
  const verify = await call('/api/auth/otp/verify', {
    method: 'POST',
    body: { email, code },
  });
  expect(verify.status).toBe(200);
  const body = verify.body as { token: string; user: { role: string } };
  expect(body.user.role).toBe(role);
  return body.token;
}

async function submitOwnerVerification(ownerToken: string, businessName: string) {
  const submitted = await call('/api/owner/verification', {
    method: 'POST',
    token: ownerToken,
    body: {
      businessName,
      contactPhone: '9845012345',
      whatsapp: '9845012345',
      city: 'Bengaluru',
      area: 'Koramangala',
      bio: 'Two PGs in south Bengaluru.',
      documents: [{ docType: 'id_proof', reference: 'Aadhaar ending 1234 (test)' }],
    },
  });
  expect(submitted.status).toBe(200);
  const profile = (await call('/api/owner/profile', { token: ownerToken })).body as {
    profile: { id: string; verificationStatus: string };
  };
  expect(profile.profile.verificationStatus).toBe('pending');
  return profile.profile.id;
}

async function approveOwnerVerified(ownerToken: string, businessName: string) {
  const ownerId = await submitOwnerVerification(ownerToken, businessName);
  const approved = await call(`/api/admin/owners/${ownerId}/decision`, {
    method: 'POST',
    token: tokens.admin,
    body: { action: 'approve' },
  });
  expect(approved.status).toBe(200);
}

async function createListing(
  token: string,
  title: string,
  rooms: unknown[],
  status: 'draft' | 'pending',
  gender: 'boys' | 'girls' | 'coed' = 'girls',
) {
  const created = await call('/api/owner/properties', {
    method: 'POST',
    token,
    body: {
      title,
      description:
        'A freshly painted room close to the metro with filtered water, daily cleaning and a small terrace.',
      address: '12, 4th Cross, Koramangala',
      city: 'Bengaluru',
      area: 'Koramangala',
      genderPolicy: gender,
      foodPolicy: 'veg',
      amenities: ['WiFi', 'Geyser'],
      rooms,
    },
  });
  expect(created.status).toBe(200);
  const id = (created.body as { id: string }).id;
  if (status === 'pending') {
    const submitted = await call(`/api/owner/properties/${id}/submit`, {
      method: 'POST',
      token,
    });
    expect(submitted.status).toBe(200);
  }
  return id;
}

function multipart(boundary: string, filename: string, contentType: string, data: Buffer) {
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return Buffer.concat([head, data, tail]);
}

beforeAll(async () => {
  await resetTestDatabase();
  await query(
    `insert into app_users (email, full_name, role, password_hash, email_verified_at)
     values ($1, 'Ops Operator', 'admin', $2, now())`,
    [EMAIL.admin, await hashPassword(PASSWORD)],
  );
  app = buildApp();
  await app.ready();
  const signin = await call('/api/auth/signin', {
    method: 'POST',
    body: { email: EMAIL.admin, password: PASSWORD },
  });
  expect(signin.status).toBe(200);
  tokens.admin = (signin.body as { token: string }).token;
});

afterAll(async () => {
  if (app) await app.close();
  await closePool();
});

describe('accounts', () => {
  it('rejects a self-service admin signup', async () => {
    const response = await call('/api/auth/signup', {
      method: 'POST',
      body: { email: 'sneaky@example.com', fullName: 'Sneaky', password: PASSWORD, role: 'admin' },
    });
    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toMatch(/tenant|owner|invalid/i);
  });

  it('verifies email with the OTP that was actually sent', async () => {
    tokens.ownerA = await signUpAndVerify(EMAIL.ownerA, 'Anita Rao', 'owner');
    tokens.ownerB = await signUpAndVerify(EMAIL.ownerB, 'Bala Shetty', 'owner');
    tokens.tenant = await signUpAndVerify(EMAIL.tenant, 'Tara Iyer', 'tenant');

    const me = await call('/api/auth/me', { token: tokens.tenant });
    expect(me.status).toBe(200);
    expect((me.body as { user: { email: string } }).user.email).toBe(EMAIL.tenant);
  });

  it('rejects a wrong OTP and an unverified sign-in', async () => {
    const email = 'late.verify@example.com';
    await call('/api/auth/signup', {
      method: 'POST',
      body: { email, fullName: 'Late Verify', password: PASSWORD, role: 'tenant' },
    });
    const wrong = await call('/api/auth/otp/verify', {
      method: 'POST',
      body: { email, code: '000000' },
    });
    expect(wrong.status).toBe(400);

    const signin = await call('/api/auth/signin', {
      method: 'POST',
      body: { email, password: PASSWORD },
    });
    expect(signin.status).toBe(401);
  });
});

describe('ownership and moderation', () => {
  it('refuses listing creation from a tenant account', async () => {
    const created = await call('/api/owner/properties', {
      method: 'POST',
      token: tokens.tenant,
      body: {
        title: 'Sunrise Rooms Koramangala',
        description:
          'Two sharing options in a quiet lane with home-style veg meals and a study desk in every room.',
        address: '14, 5th Block, 80 Feet Road, Koramangala',
        city: 'Bengaluru',
        area: 'Koramangala',
        genderPolicy: 'girls',
        foodPolicy: 'veg',
        amenities: ['WiFi', 'Geyser', 'Laundry'],
        rooms: [
          { name: 'Double sharing', sharing: 2, monthlyRent: 8500, deposit: 8500, totalBeds: 6, availableBeds: 2 },
        ],
      },
    });
    expect(created.status).toBe(403);
  });

  it('lets an owner submit a listing and an admin approve it', async () => {
    // Owner B submits verification and stays pending so the queue shows documents for review.
    await submitOwnerVerification(tokenFor('ownerB'), 'Bala Living');
    await approveOwnerVerified(tokenFor('ownerA'), 'Sunrise Stays');

    state.listingId = await createListing(
      tokenFor('ownerA'),
      'Sunrise Rooms Koramangala',
      [
        { name: 'Single room', sharing: 1, monthlyRent: 13500, deposit: 13500, totalBeds: 3, availableBeds: 1 },
        { name: 'Double sharing', sharing: 2, monthlyRent: 8500, deposit: 8500, totalBeds: 6, availableBeds: 2 },
        { name: 'Triple sharing', sharing: 3, monthlyRent: 6500, deposit: 6500, totalBeds: 3, availableBeds: 0 },
      ],
      'pending',
    );

    const guestView = await call(`/api/listings/${state.listingId}`);
    expect(guestView.status).toBe(404);

    const queue = await call('/api/admin/queue', { token: tokens.admin });
    expect(queue.status).toBe(200);
    const queueBody = queue.body as {
      properties: { id: string }[];
      owners: { id: string; documents: { docType: string; reference: string }[] }[];
    };
    expect(queueBody.properties.map((item) => item.id)).toContain(state.listingId);

    const pendingOwner = queueBody.owners.find((owner) => owner.documents.length > 0);
    expect(pendingOwner?.documents[0]?.docType).toBe('id_proof');
    expect(pendingOwner?.id).toBeDefined();
    // Then approve the still-pending owner so the rest of the journey proceeds.
    const ownerApproved = await call(`/api/admin/owners/${pendingOwner?.id}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'approve' },
    });
    expect(ownerApproved.status).toBe(200);    const approved = await call(`/api/admin/listings/${state.listingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'approve' },
    });
    expect(approved.status).toBe(200);

    const listing = await call(`/api/listings/${state.listingId}`);
    expect(listing.status).toBe(200);
    const detail = (listing.body as { listing: { rooms: { id: string; name: string; availableBeds: number }[]; owner: { verificationStatus: string } } }).listing;
    expect(detail.owner.verificationStatus).toBe('approved');
    expect(detail.rooms).toHaveLength(3);
    state.roomA1 = detail.rooms.find((room) => room.name === 'Single room')?.id;
    state.roomA2 = detail.rooms.find((room) => room.name === 'Triple sharing')?.id;
    expect(state.roomA1).toBeTruthy();
    expect(state.roomA2).toBeTruthy();
  });

  it('keeps one owner out of another owner\'s listings and mutations', async () => {
    const ownerBList = await call('/api/owner/properties', { token: tokens.ownerB });
    expect(ownerBList.status).toBe(200);
    expect((ownerBList.body as { items: unknown[] }).items).toHaveLength(0);

    const patch = await call(`/api/owner/properties/${state.listingId}`, {
      method: 'PATCH',
      token: tokens.ownerB,
      body: { title: 'Hijacked listing name' },
    });
    expect(patch.status).toBe(404);

    const submit = await call(`/api/owner/properties/${state.listingId}/submit`, {
      method: 'POST',
      token: tokens.ownerB,
    });
    expect(submit.status).toBe(404);

    const archive = await call(`/api/owner/properties/${state.listingId}/archive`, {
      method: 'POST',
      token: tokens.ownerB,
    });
    expect(archive.status).toBe(404);

    const availability = await call(`/api/owner/rooms/${state.roomA1}/availability`, {
      method: 'POST',
      token: tokens.ownerB,
      body: { availableBeds: 3 },
    });
    expect(availability.status).toBe(404);

    const upload = await call(`/api/owner/properties/${state.listingId}/photos`, {
      method: 'POST',
      token: tokens.ownerB,
      payload: multipart('----x', 'room.jpg', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00])),
      headers: { 'content-type': 'multipart/form-data; boundary=----x' },
    });
    expect(upload.status).toBe(404);
  });

  it('rejects invalid availability values and missing moderation reasons', async () => {
    const tooMany = await call(`/api/owner/rooms/${state.roomA1}/availability`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { availableBeds: 99 },
    });
    expect(tooMany.status).toBe(400);

    const ok = await call(`/api/owner/rooms/${state.roomA1}/availability`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { availableBeds: 1 },
    });
    expect(ok.status).toBe(200);

    state.pendingListingId = await createListing(
      tokenFor('ownerB'),
      'Bala Nest Whitefield',
      [{ name: 'Double sharing', sharing: 2, monthlyRent: 9500, deposit: 9500, totalBeds: 4, availableBeds: 4 }],
      'pending',
    );

    const noReason = await call(`/api/admin/listings/${state.pendingListingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'reject' },
    });
    expect(noReason.status).toBe(400);

    const rejected = await call(`/api/admin/listings/${state.pendingListingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'reject', reason: 'Add an exterior photo before going live.' },
    });
    expect(rejected.status).toBe(200);

    const ownerView = await call('/api/owner/properties', { token: tokens.ownerB });
    const rejectedListing = (
      ownerView.body as { items: { id: string; status: string; moderationNote: string | null }[] }
    ).items.find((item) => item.id === state.pendingListingId);
    expect(rejectedListing?.status).toBe('rejected');
    expect(rejectedListing?.moderationNote).toMatch(/exterior photo/);

    const guestSearch = await call('/api/search?city=Bengaluru');
    const ids = (guestSearch.body as { items: { id: string }[] }).items.map((item) => item.id);
    expect(ids).not.toContain(state.pendingListingId);
  });

  it('records who moderated what and when', async () => {
    const queue = await call('/api/admin/queue', { token: tokens.admin });
    const events = (queue.body as { events: { action: string; actor: string; entityId: string }[] }).events;
    const approval = events.find((event) => event.action === 'approve' && event.entityId === state.listingId);
    expect(approval?.actor).toBe('Ops Operator');
  });

  it('reports platform stats to admins only', async () => {
    const stats = await call('/api/admin/stats', { token: tokens.admin });
    expect(stats.status).toBe(200);
    const body = stats.body as Record<string, number>;
    expect(body.owners).toBeGreaterThan(0);
    expect(body.liveListings).toBeGreaterThan(0);

    const denied = await call('/api/admin/stats', { token: tokens.tenant });
    expect(denied.status).toBe(403);
  });
});

describe('guest search', () => {
  it('shows only approved listings and honours budget, gender and sorting', async () => {
    const all = await call('/api/search?city=Bengaluru');
    expect(all.status).toBe(200);
    const items = (all.body as { items: { id: string; genderPolicy: string; minRent: number }[] }).items;
    expect(items.map((item) => item.id)).toContain(state.listingId);
    expect(items.every((item) => item.genderPolicy === 'girls')).toBe(true);

    const cheap = await call('/api/search?city=Bengaluru&maxRent=7000');
    expect(cheap.status).toBe(200);
    expect((cheap.body as { items: unknown[] }).items).toHaveLength(1);

    const badBudget = await call('/api/search?city=Bengaluru&maxRent=100');
    expect(badBudget.status).toBe(400);

    const girls = await call('/api/search?city=Bengaluru&gender=girls');
    expect((girls.body as { items: { genderPolicy: string }[] }).items.every((item) => item.genderPolicy === 'girls')).toBe(true);

    const boys = await call('/api/search?city=Bengaluru&gender=boys');
    expect((boys.body as { items: unknown[] }).items).toHaveLength(0);

    const area = await call('/api/search?area=kora');
    expect((area.body as { items: unknown[] }).items.length).toBeGreaterThan(0);

    const sorted = await call('/api/search?city=Bengaluru&sort=price_asc');
    const rents = (sorted.body as { items: { minRent: number }[] }).items.map((item) => item.minRent);
    expect([...rents].sort((a, b) => a - b)).toEqual(rents);

    const cities = await call('/api/cities');
    expect((cities.body as { items: { city: string }[] }).items[0]?.city).toBe('Bengaluru');
  });
});

describe('tenant journey', () => {
  it('saves and unsaves a listing on the server', async () => {
    const save = await call('/api/me/shortlist', {
      method: 'POST',
      token: tokens.tenant,
      body: { propertyId: state.listingId },
    });
    expect(save.status).toBe(200);

    const saved = await call('/api/me/shortlist', { token: tokens.tenant });
    expect((saved.body as { items: { id: string }[] }).items.map((item) => item.id)).toContain(state.listingId);

    const remove = await call(`/api/me/shortlist/${state.listingId}`, {
      method: 'DELETE',
      token: tokens.tenant,
    });
    expect(remove.status).toBe(200);
    const after = await call('/api/me/shortlist', { token: tokens.tenant });
    expect((after.body as { items: unknown[] }).items).toHaveLength(0);
  });

  it('requires terms, blocks duplicates and refuses a full room', async () => {
    const noTerms = await call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: { propertyId: state.listingId, roomTypeId: state.roomA1, termsAccepted: false },
    });
    expect(noTerms.status).toBe(400);

    const full = await call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: { propertyId: state.listingId, roomTypeId: state.roomA2, termsAccepted: true },
    });
    expect(full.status).toBe(409);

    const created = await call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: {
        propertyId: state.listingId,
        roomTypeId: state.roomA1,
        termsAccepted: true,
        message: 'Can I visit on Saturday?',
      },
    });
    expect(created.status).toBe(200);
    const booking = (created.body as { booking: { id: string; status: string; rentAtSubmission: number } }).booking;
    expect(booking.status).toBe('requested');
    expect(booking.rentAtSubmission).toBe(13500);
    state.bookingId = booking.id;

    const duplicate = await call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: { propertyId: state.listingId, roomTypeId: state.roomA1, termsAccepted: true },
    });
    expect(duplicate.status).toBe(409);
  });

  it('shows the request and renter name to its owner only', async () => {
    const dashboard = await call('/api/owner/dashboard', { token: tokens.ownerA });
    expect(dashboard.status).toBe(200);
    const body = dashboard.body as {
      counts: { openRequests: number };
      recentRequests: { id: string; tenantName: string | null; status: string }[];
    };
    const mine = body.recentRequests.find((item) => item.id === state.bookingId);
    expect(mine?.status).toBe('requested');
    expect(mine?.tenantName).toBeTruthy();
    expect(body.counts.openRequests).toBeGreaterThanOrEqual(1);

    const bookings = await call('/api/owner/bookings', { token: tokens.ownerA });
    expect((bookings.body as { items: { id: string }[] }).items.map((item) => item.id)).toContain(
      state.bookingId,
    );

    const otherDashboard = await call('/api/owner/dashboard', { token: tokens.ownerB });
    const other = otherDashboard.body as {
      recentRequests: { id: string }[];
      counts: { openRequests: number };
    };
    expect(other.recentRequests.map((item) => item.id)).not.toContain(state.bookingId);
    expect(other.counts.openRequests).toBe(0);

    const otherBookings = await call('/api/owner/bookings', { token: tokens.ownerB });
    expect((otherBookings.body as { items: { id: string }[] }).items).toHaveLength(0);
  });

  it('blocks reviews before a completed visit and unauthorised status changes', async () => {
    const early = await call('/api/reviews', {
      method: 'POST',
      token: tokens.tenant,
      body: { bookingId: state.bookingId, rating: 4, body: 'Seems fine so far.' },
    });
    expect(early.status).toBe(409);

    const foreignDecision = await call(`/api/owner/bookings/${state.bookingId}/decision`, {
      method: 'POST',
      token: tokens.ownerB,
      body: { action: 'accept' },
    });
    expect(foreignDecision.status).toBe(403);

    const tenantAsAdmin = await call('/api/admin/queue', { token: tokens.tenant });
    expect(tenantAsAdmin.status).toBe(403);
  });

  it('accepts, reserves a bed, completes and then allows one review', async () => {
    const before = await call(`/api/listings/${state.listingId}`);
    const beforeRoom = (before.body as { listing: { rooms: { id: string; availableBeds: number }[] } }).listing.rooms.find(
      (room) => room.id === state.roomA1,
    );
    expect(beforeRoom?.availableBeds).toBe(1);

    const accepted = await call(`/api/owner/bookings/${state.bookingId}/decision`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { action: 'accept', note: 'Saturday 11 am works.' },
    });
    expect(accepted.status).toBe(200);

    const after = await call(`/api/listings/${state.listingId}`);
    const afterRoom = (after.body as { listing: { rooms: { id: string; availableBeds: number }[] } }).listing.rooms.find(
      (room) => room.id === state.roomA1,
    );
    expect(afterRoom?.availableBeds).toBe(0);

    const bookings = await call('/api/me/bookings', { token: tokens.tenant });
    const mine = (bookings.body as { items: { id: string; status: string; ownerNote: string | null }[] }).items.find(
      (item) => item.id === state.bookingId,
    );
    expect(mine?.status).toBe('accepted');
    expect(mine?.ownerNote).toMatch(/Saturday/);

    const completed = await call(`/api/owner/bookings/${state.bookingId}/complete`, {
      method: 'POST',
      token: tokens.ownerA,
    });
    expect(completed.status).toBe(200);

    const review = await call('/api/reviews', {
      method: 'POST',
      token: tokens.tenant,
      body: { bookingId: state.bookingId, rating: 5, body: 'Quiet, clean and the owner was on time.' },
    });
    expect(review.status).toBe(200);

    const again = await call('/api/reviews', {
      method: 'POST',
      token: tokens.tenant,
      body: { bookingId: state.bookingId, rating: 3, body: 'Trying to post twice here.' },
    });
    expect(again.status).toBe(409);

    const listing = await call(`/api/listings/${state.listingId}`);
    const detail = listing.body as { listing: { rating: number; reviews: { author: string }[] } };
    expect(detail.listing.rating).toBe(5);
    expect(detail.listing.reviews).toHaveLength(1);
    expect(detail.listing.reviews[0]?.author).toBe('Tara');
  });

  it('cancels a request and releases the reserved bed', async () => {
    await call(`/api/owner/rooms/${state.roomA1}/availability`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { availableBeds: 1 },
    });
    const created = await call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: { propertyId: state.listingId, roomTypeId: state.roomA1, termsAccepted: true },
    });
    expect(created.status).toBe(200);
    const id = (created.body as { booking: { id: string } }).booking.id;

    await call(`/api/owner/bookings/${id}/decision`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { action: 'accept' },
    });
    const cancelled = await call(`/api/bookings/${id}/cancel`, { method: 'POST', token: tokens.tenant });
    expect(cancelled.status).toBe(200);

    const listing = await call(`/api/listings/${state.listingId}`);
    const room = (listing.body as { listing: { rooms: { id: string; availableBeds: number }[] } }).listing.rooms.find(
      (item) => item.id === state.roomA1,
    );
    expect(room?.availableBeds).toBe(1);
  });
});

describe('uploads and account recovery', () => {
  it('accepts a real image and refuses non-images', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
    const good = await call(`/api/owner/properties/${state.listingId}/photos`, {
      method: 'POST',
      token: tokens.ownerA,
      payload: multipart('----photo', 'room.jpg', 'image/jpeg', jpeg),
      headers: { 'content-type': 'multipart/form-data; boundary=----photo' },
    });
    expect(good.status).toBe(200);

    const bad = await call(`/api/owner/properties/${state.listingId}/photos`, {
      method: 'POST',
      token: tokens.ownerA,
      payload: multipart('----text', 'notes.txt', 'text/plain', Buffer.from('not an image')),
      headers: { 'content-type': 'multipart/form-data; boundary=----text' },
    });
    expect(bad.status).toBe(400);

    const spoofed = await call(`/api/owner/properties/${state.listingId}/photos`, {
      method: 'POST',
      token: tokens.ownerA,
      payload: multipart('----spoof', 'room.jpg', 'image/jpeg', Buffer.from('definitely not a jpeg')),
      headers: { 'content-type': 'multipart/form-data; boundary=----spoof' },
    });
    expect(spoofed.status).toBe(400);
  });

  it('serves an owner their full listing and reorders photos safely', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
    for (const boundary of ['----order1', '----order2']) {
      const upload = await call(`/api/owner/properties/${state.listingId}/photos`, {
        method: 'POST',
        token: tokens.ownerA,
        payload: multipart(boundary, 'room.jpg', 'image/jpeg', jpeg),
        headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      });
      expect(upload.status).toBe(200);
    }

    type OwnerDetail = {
      listing: {
        id: string;
        status: string;
        rooms: { id: string }[];
        photos: { id: string; isCover: boolean }[];
      };
    };
    const detail = await call(`/api/owner/properties/${state.listingId}`, { token: tokens.ownerA });
    expect(detail.status).toBe(200);
    const before = (detail.body as OwnerDetail).listing;
    expect(before.rooms.length).toBeGreaterThan(0);
    expect(before.photos.length).toBeGreaterThanOrEqual(2);

    const order = before.photos.map((photo) => photo.id).reverse();
    const reorder = await call(`/api/owner/properties/${state.listingId}/photos/order`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { photoIds: order },
    });
    expect(reorder.status).toBe(200);

    const after = await call(`/api/owner/properties/${state.listingId}`, { token: tokens.ownerA });
    const photos = (after.body as OwnerDetail).listing.photos;
    expect(photos.map((photo) => photo.id)).toEqual(order);
    expect(photos[0]?.isCover).toBe(true);

    const otherOwner = await call(`/api/owner/properties/${state.listingId}`, { token: tokens.ownerB });
    expect(otherOwner.status).toBe(404);

    const partial = await call(`/api/owner/properties/${state.listingId}/photos/order`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { photoIds: order.slice(1) },
    });
    expect(partial.status).toBe(400);
  });

  it('notifies owners about moderation decisions and clears unread state', async () => {
    const list = await call('/api/me/notifications', { token: tokens.ownerB });
    expect(list.status).toBe(200);
    const body = list.body as {
      items: { id: string; kind: string; readAt: string | null }[];
      unread: number;
    };
    expect(body.items.some((item) => item.kind === 'listing_rejected')).toBe(true);
    expect(body.unread).toBeGreaterThan(0);

    const unread = body.items.find((item) => item.readAt === null);
    expect(unread).toBeDefined();
    const marked = await call(`/api/me/notifications/${unread!.id}/read`, {
      method: 'POST',
      token: tokens.ownerB,
    });
    expect(marked.status).toBe(200);

    const otherOwner = await call('/api/me/notifications', { token: tokens.ownerA });
    expect(
      (otherOwner.body as { items: { id: string }[] }).items.map((item) => item.id),
    ).not.toContain(unread!.id);

    const all = await call('/api/me/notifications/read-all', {
      method: 'POST',
      token: tokens.ownerB,
    });
    expect(all.status).toBe(200);
    const cleared = await call('/api/me/notifications', { token: tokens.ownerB });
    expect((cleared.body as { unread: number }).unread).toBe(0);
  });

  it('recovers a password by email code and revokes old sessions', async () => {
    const request = await call('/api/auth/otp/request', {
      method: 'POST',
      body: { email: EMAIL.ownerA, purpose: 'password_reset' },
    });
    expect(request.status).toBe(200);
    const code = await latestOtp(EMAIL.ownerA);
    const newPassword = 'NewBrightRoom456!';
    const recovered = await call('/api/auth/recover', {
      method: 'POST',
      body: { email: EMAIL.ownerA, code, password: newPassword },
    });
    expect(recovered.status).toBe(200);
    const newToken = (recovered.body as { token: string }).token;

    const oldSignin = await call('/api/auth/signin', {
      method: 'POST',
      body: { email: EMAIL.ownerA, password: PASSWORD },
    });
    expect(oldSignin.status).toBe(401);

    const oldSession = await call('/api/auth/me', { token: tokens.ownerA });
    expect(oldSession.status).toBe(401);

    const me = await call('/api/auth/me', { token: newToken });
    expect(me.status).toBe(200);

    const logout = await call('/api/auth/logout', { method: 'POST', token: newToken });
    expect(logout.status).toBe(200);
    const afterLogout = await call('/api/auth/me', { token: newToken });
    expect(afterLogout.status).toBe(401);
  });

  it('serves backend plan data without enabling payments', async () => {
    const plans = await call('/api/plans');
    expect(plans.status).toBe(200);
    const body = plans.body as { items: { code: string }[]; paymentsEnabled: boolean };
    expect(body.items.length).toBeGreaterThanOrEqual(3);
    expect(body.paymentsEnabled).toBe(false);
  });
});

describe('account hardening and support', () => {
  it('rejects an expired session and accepts the same action after re-sign-in', async () => {
    const email = 'expiry.tenant@example.com';
    const token = await signUpAndVerify(email, 'Expiry Tenant', 'tenant');
    expect((await call('/api/auth/me', { token })).status).toBe(200);

    const listing = await query<{ id: string }>(
      "select id from properties where status = 'approved' and archived_at is null order by created_at limit 1",
    );
    const propertyId = listing[0]!.id;

    await query(
      `update auth_sessions set expires_at = now() - interval '1 minute'
       where user_id = (select id from app_users where lower(email) = lower($1))`,
      [email],
    );
    const stale = await call('/api/me/shortlist', { token });
    expect(stale.status).toBe(401);

    const signin = await call('/api/auth/signin', {
      method: 'POST',
      body: { email, password: PASSWORD },
    });
    expect(signin.status).toBe(200);
    const fresh = (signin.body as { token: string }).token;
    expect(fresh).not.toBe(token);

    const retried = await call('/api/me/shortlist', {
      method: 'POST',
      token: fresh,
      body: { propertyId },
    });
    expect(retried.status).toBe(200);
    const saved = await call('/api/me/shortlist', { token: fresh });
    expect((saved.body as { items: { id: string }[] }).items.map((item) => item.id)).toContain(
      propertyId,
    );
  });

  it('throttles a resend, supersedes the old code and rejects an expired one', async () => {
    const email = 'otp.lifecycle@example.com';
    const signup = await call('/api/auth/signup', {
      method: 'POST',
      body: { email, fullName: 'Otp Lifecycle', password: PASSWORD, role: 'tenant' },
    });
    expect(signup.status).toBe(200);
    const sent = signup.body as { resendAfterSeconds: number; expiresInMinutes: number };
    expect(sent.resendAfterSeconds).toBe(30);
    expect(sent.expiresInMinutes).toBe(10);
    const firstCode = await latestOtp(email);

    const throttled = await call('/api/auth/otp/request', {
      method: 'POST',
      body: { email, purpose: 'signup_verify' },
    });
    expect(throttled.status).toBe(429);
    const throttledBody = throttled.body as { details: { retryAfterSeconds: number } };
    expect(throttledBody.details.retryAfterSeconds).toBeGreaterThan(0);
    expect((await query<{ n: string }>(
      "select count(*)::text as n from email_tokens where lower(email) = lower($1)",
      [email],
    ))[0]!.n).toBe('1');

    await query(
      "update email_tokens set created_at = now() - interval '2 minutes' where lower(email) = lower($1)",
      [email],
    );
    const resent = await call('/api/auth/otp/request', {
      method: 'POST',
      body: { email, purpose: 'signup_verify' },
    });
    expect(resent.status).toBe(200);
    const secondCode = await latestOtp(email);
    expect(secondCode).not.toBe(firstCode);

    const superseded = await call('/api/auth/otp/verify', {
      method: 'POST',
      body: { email, code: firstCode },
    });
    expect(superseded.status).toBe(400);
    expect((superseded.body as { details: { reason: string } }).details.reason).toBe('wrong_code');

    await query(
      "update email_tokens set expires_at = now() - interval '1 minute' where lower(email) = lower($1)",
      [email],
    );
    const expired = await call('/api/auth/otp/verify', {
      method: 'POST',
      body: { email, code: secondCode },
    });
    expect(expired.status).toBe(400);
    expect((expired.body as { details: { reason: string } }).details.reason).toBe('expired');
  });

  it('accepts one support request per email per minute', async () => {
    const email = 'support.check@example.com';
    const short = await call('/api/support', {
      method: 'POST',
      body: { email, category: 'account', message: 'hi' },
    });
    expect(short.status).toBe(400);

    const accepted = await call('/api/support', {
      method: 'POST',
      body: {
        email,
        category: 'account',
        message: 'I cannot sign in after resetting my password. Please help.',
      },
    });
    expect(accepted.status).toBe(200);
    const receipt = accepted.body as { reference: string; message: string };
    expect(receipt.reference).toMatch(/^[A-Z0-9]{8}$/);
    expect(receipt.message).toContain(receipt.reference);

    const again = await call('/api/support', {
      method: 'POST',
      body: { email, category: 'other', message: 'Adding detail to the message I just sent.' },
    });
    expect(again.status).toBe(429);
    expect(
      (again.body as { details: { retryAfterSeconds: number } }).details.retryAfterSeconds,
    ).toBeGreaterThan(0);

    const stored = await query<{ n: string }>(
      'select count(*)::text as n from support_requests where lower(email) = lower($1)',
      [email],
    );
    expect(stored[0]!.n).toBe('1');
  });

  it('attaches an authenticated support request to the account', async () => {
    const email = 'tenant.support@example.com';
    const token = await signUpAndVerify(email, 'Support Tenant', 'tenant');
    const accepted = await call('/api/support', {
      method: 'POST',
      token,
      body: {
        email,
        category: 'booking',
        message: 'The owner moved my visit twice; can you help me rebook?',
      },
    });
    expect(accepted.status).toBe(200);
    const stored = await query<{ user_id: string | null }>(
      'select user_id from support_requests where lower(email) = lower($1) order by created_at desc limit 1',
      [email],
    );
    expect(stored[0]!.user_id).not.toBeNull();
  });
});
