import { randomBytes, randomUUID, scrypt as scryptCallback } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import nodemailer from 'nodemailer';
import sharp from 'sharp';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createNodePhotoServices } from '../src/node-photo-services.js';
import { notifyDevice } from '../src/push.js';
import * as mailer from '../src/mailer.js';
import { ApiError } from '../src/errors.js';
import { hashPassword, hashSecret } from '../src/auth.js';
import { adminQuery, appPool, closePool, verifyDatabaseBoundaries, withUser } from '../src/db.js';
import { config } from '../src/config.js';
import { cleanupRateLimitBuckets, PostgresRateLimitStore } from '../src/rate-limit-store.js';
import { resetTestDatabase } from './reset-db.js';
import { migrate } from '../scripts/migrations.js';
import { reconcileUploads } from '../scripts/reconcile-uploads.js';

let app: FastifyInstance;

const EMAIL = {
  ownerA: 'owner.a@example.com',
  ownerB: 'owner.b@example.com',
  tenant: 'tenant.a@example.com',
  admin: 'operator@example.com',
};

const PASSWORD = 'BrightRoom123!';
const scrypt = promisify(scryptCallback);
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
    // Give portal fixtures a separate loopback client so they do not consume
    // the native suite's per-IP authentication quota.
    remoteAddress: headers['x-findnearpg-client'] ? '127.0.0.2' : '127.0.0.1',
    method: options.method ?? 'GET',
    url: path,
    headers,
    payload: (options.payload ?? (options.body ? JSON.stringify(options.body) : undefined)) as never,
  });
  return {
    status: response.statusCode,
    body: response.body ? safeJson(response.body) : null,
    headers: response.headers,
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function latestOtp(email: string): Promise<string> {
  const rows = await adminQuery<{ body: string }>(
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
      pin: { lat: 12.935, lng: 77.622 },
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
  await adminQuery(
    `insert into app_users (email, full_name, role, password_hash, email_verified_at)
     values ($1, 'Ops Operator', 'admin', $2, now())`,
    [EMAIL.admin, await hashPassword(PASSWORD)],
  );
  await mkdir(config.uploadDir, { recursive: true });
  app = buildApp(createNodePhotoServices(config.uploadDir));
  app.route({ method: ['GET', 'POST'], url: '/api/test-unavailable', handler: async () => {
    throw Object.assign(new Error('private driver information'), { code: 'ECONNRESET' });
  } });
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

describe('database setup', () => {
  it('allows direct browser navigation only to the anonymous health endpoint', async () => {
    const headers = { 'sec-fetch-site': 'none', 'sec-fetch-mode': 'navigate' };
    const apiHealth = await call('/api/health', { headers });
    expect(apiHealth.status).toBe(200);
    expect(apiHealth.body).toEqual({ ok: true, env: 'local' });
    const link = { ...headers, 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'document' };
    const root = await call('/', { headers: link });
    expect(root.status).toBe(200);
    expect(root.body).toEqual(apiHealth.body);
    expect(root.headers['cache-control']).toBe('no-store');
    expect((await call('/api/search', { headers: link })).status).toBe(403);
    expect((await call('/api/search', { headers })).status).toBe(403);
    const rejected: Record<string, string>[] = [
      { origin: 'https://example.org' }, { authorization: 'Bearer example' }, { cookie: 'session=example' },
      { 'sec-fetch-site': 'cross-site' }, { 'x-findnearpg-client': 'web' },
    ];
    for (const extra of rejected) {
      expect((await call('/api/health', { headers: { ...headers, ...extra } })).status).toBe(403);
      expect((await call('/', { headers: { ...headers, ...extra } })).status).toBe(403);
    }
  });

  it('returns a generated request correlation ID', async () => {
    const response = await call('/api/health');
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('keeps database outages distinct from empty data and avoids suggesting a blind write retry', async () => {
    for (const method of ['GET', 'POST'] as const) {
      const result = await app.inject({ method, url: '/api/test-unavailable' });
      expect(result.statusCode).toBe(503);
      expect(result.headers['cache-control']).toBe('no-store');
      expect(result.headers['retry-after']).toBe(method === 'GET' ? '30' : undefined);
      expect(result.json().code).toBe('service_unavailable');
      expect(result.body).not.toMatch(/private driver|ECONNRESET|items/);
      if (method === 'POST') expect(result.json().error).toContain('check its status');
    }
  });

  it('verifies a separate restricted API database login', async () => {
    await verifyDatabaseBoundaries();
    const { rows } = await appPool.query<{ member: boolean; is_superuser: boolean; bypass_rls: boolean }>(`
      select pg_has_role(current_user, 'findnearpg_api', 'member') as member,
        rolsuper as is_superuser, rolbypassrls as bypass_rls
      from pg_roles where rolname = current_user
    `);
    expect(rows[0]).toEqual({ member: true, is_superuser: false, bypass_rls: false });
  });

  it('discards a connection when rolling back fails and retains the original error', async () => {
    const client = await appPool.connect();
    const connect = vi.spyOn(appPool, 'connect').mockResolvedValueOnce(client);
    const release = vi.spyOn(client, 'release');
    const failed = new Error('operation interrupted');
    try {
      await expect(withUser({ userId: null, role: 'anonymous' }, async (transaction) => {
        vi.spyOn(transaction, 'query').mockRejectedValueOnce(new Error('connection lost'));
        throw failed;
      })).rejects.toBe(failed);
      expect(release).toHaveBeenCalledWith(true);
    } finally {
      connect.mockRestore();
      release.mockRestore();
    }
  });

  it('denies temporary DDL for the login and request role while permitting normal reads', async () => {
    const client = await appPool.connect();
    try {
      for (const switchRole of [false, true]) {
        await client.query('begin');
        try {
          if (switchRole) await client.query('set local role findnearpg_api');
          await client.query('select id from properties limit 0');
          await expect(client.query('create temporary table denied_temp_probe(id int)'))
            .rejects.toMatchObject({ code: '42501' });
        } finally {
          await client.query('rollback');
        }
      }
    } finally {
      client.release();
    }
    expect((await call('/api/health')).status).toBe(200);
  });

  it('refuses startup when the runtime group regains TEMP, then recovers after revocation', async () => {
    await adminQuery('grant temporary on database findnearpg_test to findnearpg_runtime');
    try {
      await expect(verifyDatabaseBoundaries()).rejects.toThrow('not restricted');
    } finally {
      await adminQuery('revoke temporary on database findnearpg_test from findnearpg_runtime');
    }
    await verifyDatabaseBoundaries();
  });

  it('indexes linked deletion jobs without retaining null user IDs in the index', async () => {
    const rows = await adminQuery(`
      select i.indisvalid and i.indisready as ready,
        pg_get_indexdef(i.indexrelid, 1, true) as first_key,
        pg_get_expr(i.indpred, i.indrelid) as predicate
      from pg_index i
      where i.indrelid = 'account_deletion_jobs'::regclass
        and i.indexrelid = 'account_deletion_jobs_user_idx'::regclass
    `);
    expect(rows).toEqual([{ ready: true, first_key: 'user_id', predicate: '(user_id IS NOT NULL)' }]);
  });

  it('shares fixed-window counters across separate rate-limit store instances', async () => {
    const scope = `regression-${randomUUID()}`;
    const first = new PostgresRateLimitStore({ timeWindow: 60_000, groupId: scope });
    const second = new PostgresRateLimitStore({ timeWindow: 60_000, groupId: scope });
    const increment = (store: PostgresRateLimitStore) => new Promise<{ current: number; ttl: number }>((resolve, reject) => {
      store.incr('synthetic-client', (error, result) => error ? reject(error) : resolve(result!));
    });
    const results = await Promise.all(Array.from({ length: 64 }, (_, i) => increment(i % 2 ? first : second)));
    expect(results.map((r) => r.current).sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    expect(results.every((r) => r.ttl > 0 && r.ttl <= 60_000)).toBe(true);
  });

  it('bounds cleanup, skips locked expired buckets and preserves active limits', async () => {
    const activeKey = randomBytes(32).toString('hex');
    await appPool.query('select * from fn_rate_limit_incr($1, 60000)', [activeKey]);
    await adminQuery(`insert into rate_limit_buckets(bucket_key, current_count, expires_at)
      select lpad(to_hex(i), 64, '0'), 1, now() - interval '1 minute' from generate_series(1, 5002) i`);
    const lock = await appPool.connect();
    try {
      await lock.query('begin');
      await lock.query('select * from fn_rate_limit_incr($1, 60000)', ['1'.padStart(64, '0')]);
      expect(await cleanupRateLimitBuckets()).toBe(5000);
      expect(await cleanupRateLimitBuckets()).toBe(1);
    } finally {
      await lock.query('rollback');
      lock.release();
    }
    expect(await cleanupRateLimitBuckets()).toBe(1);
    const [active] = await adminQuery('select current_count from rate_limit_buckets where bucket_key = $1', [activeKey]);
    expect(active?.current_count).toBe(1);
  });

  it('isolates different route limits unless a shared budget is explicit', async () => {
    const store = new PostgresRateLimitStore({ timeWindow: 60_000 });
    const key = randomUUID();
    const hit = (url: string, groupId?: string) => new Promise<number>((resolve, reject) => {
      store.child({ routeInfo: { method: 'POST', url }, groupId }).incr(key, (error, result) =>
        error ? reject(error) : resolve(result!.current));
    });
    expect(await hit('/a')).toBe(1);
    expect(await hit('/b')).toBe(1);
    expect(await hit('/a')).toBe(2);
    expect(await hit('/a', 'auth')).toBe(1);
    expect(await hit('/b', 'auth')).toBe(2);
  });

  it('can rerun migrations without exposing tables or definer functions in public', async () => {
    expect(await migrate()).toEqual([]);
    const [state] = await adminQuery(`
      select current_schema() as schema_name,
        to_regclass('public.app_users') as public_users,
        to_regprocedure('public.fn_my_bookings()') as public_bookings,
        has_schema_privilege('findnearpg_api', 'findnearpg', 'CREATE') as can_create,
        has_function_privilege('findnearpg_api',
          'fn_notify(uuid,text,text,text,text,uuid)', 'EXECUTE') as can_notify,
        (select bool_and(relrowsecurity) from pg_class
         where relnamespace = 'findnearpg'::regnamespace and relkind = 'r') as all_rls
    `);
    expect(state).toEqual({
      schema_name: 'findnearpg',
      public_users: null,
      public_bookings: null,
      can_create: false,
      can_notify: false,
      all_rls: true,
    });
  });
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

  it('limits counterparty email reads to the guarded admin/self function', async () => {
    const [owner] = await adminQuery<{ id: string }>(
      'select id from app_users where email = $1', [EMAIL.ownerA],
    );
    const [tenant] = await adminQuery<{ id: string }>(
      'select id from app_users where email = $1', [EMAIL.tenant],
    );
    const own = await withUser({ userId: owner!.id, role: 'owner' }, (client) =>
      client.query<{ email: string }>('select fn_visible_user_email($1) as email', [owner!.id]),
    );
    expect(own.rows[0]?.email).toBe(EMAIL.ownerA);
    await expect(withUser({ userId: owner!.id, role: 'owner' }, (client) =>
      client.query('select email from app_users where id = $1', [tenant!.id]),
    )).rejects.toMatchObject({ code: '42501' });
    await expect(withUser({ userId: owner!.id, role: 'owner' }, (client) =>
      client.query('select fn_visible_user_email($1)', [tenant!.id]),
    )).rejects.toMatchObject({ code: '42501' });
    const adminEmail = await withUser({ userId: (await adminQuery<{ id: string }>(
      'select id from app_users where email = $1', [EMAIL.admin],
    ))[0]!.id, role: 'admin' }, (client) =>
      client.query<{ email: string }>('select fn_visible_user_email($1) as email', [tenant!.id]),
    );
    expect(adminEmail.rows[0]?.email).toBe(EMAIL.tenant);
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
          {
            name: 'Double sharing',
            sharing: 2,
            monthlyRent: 8500,
            deposit: 8500,
            totalBeds: 6,
            availableBeds: 2,
          },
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
        {
          name: 'Single room',
          sharing: 1,
          monthlyRent: 13500,
          deposit: 13500,
          totalBeds: 3,
          availableBeds: 1,
        },
        {
          name: 'Double sharing',
          sharing: 2,
          monthlyRent: 8500,
          deposit: 8500,
          totalBeds: 6,
          availableBeds: 2,
        },
        {
          name: 'Triple sharing',
          sharing: 3,
          monthlyRent: 6500,
          deposit: 6500,
          totalBeds: 3,
          availableBeds: 0,
        },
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
    expect(ownerApproved.status).toBe(200);
    const approved = await call(`/api/admin/listings/${state.listingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'approve' },
    });
    expect(approved.status).toBe(200);

    const listing = await call(`/api/listings/${state.listingId}`);
    expect(listing.status).toBe(200);
    const detail = (
      listing.body as {
        listing: {
          rooms: { id: string; name: string; availableBeds: number }[];
          owner: { verificationStatus: string };
        };
      }
    ).listing;
    expect(detail.owner.verificationStatus).toBe('approved');
    expect(detail.rooms).toHaveLength(3);
    expect(detail).not.toHaveProperty('pin');
    const map = await call('/api/search?city=Bengaluru&map=1');
    expect(map.status).toBe(200);
    expect(map.body).toMatchObject({ zones: [{ count: 1, rent: null, beds: null }] });
    const cell = (map.body as { zones: { id: string }[] }).zones[0]!.id;
    for (const suffix of ['', '&radius=2']) {
      const scoped = await call('/api/search?city=Bengaluru&cell=' + cell + suffix);
      expect(scoped.body).toMatchObject({ total: 1, items: [{ id: state.listingId, cell }] });
      expect(JSON.stringify(scoped.body)).not.toContain('12.935');
    }
    expect((await call('/api/search?radius=2')).status).toBe(400);
    expect((await call('/api/search?cell=88fffffffffffff')).status).toBe(400);
    state.roomA1 = detail.rooms.find((room) => room.name === 'Single room')?.id;
    state.roomA2 = detail.rooms.find((room) => room.name === 'Triple sharing')?.id;
    expect(state.roomA1).toBeTruthy();
    expect(state.roomA2).toBeTruthy();
  });

  it("keeps one owner out of another owner's listings and mutations", async () => {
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
      [
        {
          name: 'Double sharing',
          sharing: 2,
          monthlyRent: 9500,
          deposit: 9500,
          totalBeds: 4,
          availableBeds: 4,
        },
      ],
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
    const events = (queue.body as { events: { action: string; actor: string; entityId: string }[] })
      .events;
    const approval = events.find(
      (event) => event.action === 'approve' && event.entityId === state.listingId,
    );
    expect(approval?.actor).toBe('Ops Operator');
  });

  it('reports platform stats to admins only', async () => {
    const stats = await call('/api/admin/stats', { token: tokens.admin });
    expect(stats.status).toBe(200);
    const body = stats.body as Record<string, number>;
    expect(body.owners).toBeGreaterThan(0);
    expect(body.liveListings).toBeGreaterThan(0);
    expect(stats.body).toMatchObject({ inventory: { searchable: 1, available: 1, missingRooms: 0 } });
    expect((await call('/api/admin/stats', { token: tokens.ownerA })).status).toBe(403);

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

    const single = await call('/api/search?city=Bengaluru&sharing=1&available=1');
    expect(single.body).toMatchObject({ total: 1, items: [{ minRent: 13500 }] });
    for (const criteria of ['sharing=1&maxRent=7000', 'available=1&maxRent=7000']) {
      const result = await call('/api/search?city=Bengaluru&' + criteria);
      expect(result.body).toMatchObject({ total: 0, items: [] });
    }
    expect((await call('/api/search?sharing=7')).status).toBe(400);
    expect((await call('/api/search?available=false')).status).toBe(400);

    const meals = await call('/api/search?city=Bengaluru&food=veg&amenities=WiFi,Geyser');
    expect(meals.body).toMatchObject({ total: 1 });
    for (const filter of ['food=none', 'amenities=WiFi,AC']) {
      expect((await call('/api/search?city=Bengaluru&' + filter)).body).toMatchObject({ total: 0 });
    }
    expect((await call('/api/search?amenities=unknown')).status).toBe(400);
    expect((await call('/api/search?food=unknown')).status).toBe(400);

    const badBudget = await call('/api/search?city=Bengaluru&maxRent=100');
    expect(badBudget.status).toBe(400);

    const girls = await call('/api/search?city=Bengaluru&gender=girls');
    expect(
      (girls.body as { items: { genderPolicy: string }[] }).items.every(
        (item) => item.genderPolicy === 'girls',
      ),
    ).toBe(true);

    const boys = await call('/api/search?city=Bengaluru&gender=boys');
    expect((boys.body as { items: unknown[] }).items).toHaveLength(0);

    const area = await call('/api/search?area=kora');
    expect((area.body as { items: unknown[] }).items.length).toBeGreaterThan(0);
    expect((await call('/api/search?area=%25')).body).toMatchObject({ total: 0 });
    expect((await call('/api/search?area=_')).body).toMatchObject({ total: 0 });
    const published = await call('/api/public/listing-ids');
    expect(published.body).toEqual({ ids: [state.listingId], pages: 1, hasDefaultResults: true });
    expect((await call('/api/public/listing-ids?page=0')).status).toBe(400);
    const firstPage = await call('/api/search?city=Bengaluru&pageSize=1');
    const pastEnd = await call('/api/search?city=Bengaluru&pageSize=1&page=100');
    expect(firstPage.body).toMatchObject({ total: 1, hasMore: false });
    expect(pastEnd.body).toMatchObject({ total: 1, items: [], hasMore: false });

    const sorted = await call('/api/search?city=Bengaluru&sort=price_asc');
    const rents = (sorted.body as { items: { minRent: number }[] }).items.map((item) => item.minRent);
    expect([...rents].sort((a, b) => a - b)).toEqual(rents);

    const places = await call('/api/locations?q=kora');
    expect(places.body).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({
        city: 'Bengaluru', area: expect.stringMatching(/kora/i), listings: expect.any(Number),
      })]),
    });
    expect((await call('/api/locations?q=%25')).body).toEqual({ items: [], hasMore: false });
    expect((await call('/api/locations?page=0')).status).toBe(400);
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
    expect((saved.body as { items: { id: string }[] }).items.map((item) => item.id)).toContain(
      state.listingId,
    );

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

    const submit = () => call('/api/bookings', {
      method: 'POST',
      token: tokens.tenant,
      body: {
        propertyId: state.listingId,
        roomTypeId: state.roomA1,
        termsAccepted: true,
        message: 'Can I visit on Saturday?',
      },
    });
    const [created, simultaneous] = (await Promise.all([submit(), submit()])).sort((a, b) => a.status - b.status);
    expect(simultaneous!.status).toBe(409);
    if (!created) throw new Error('Missing visit receipt');
    expect(created.status).toBe(200);
    const booking = (
      created.body as { booking: { id: string; status: string; rentAtSubmission: number } }
    ).booking;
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
    const beforeRoom = (
      before.body as { listing: { rooms: { id: string; availableBeds: number }[] } }
    ).listing.rooms.find((room) => room.id === state.roomA1);
    expect(beforeRoom?.availableBeds).toBe(1);

    const accepted = await call(`/api/owner/bookings/${state.bookingId}/decision`, {
      method: 'POST',
      token: tokens.ownerA,
      body: { action: 'accept', note: 'Saturday 11 am works.' },
    });
    expect(accepted.status).toBe(200);

    const after = await call(`/api/listings/${state.listingId}`);
    const afterRoom = (
      after.body as { listing: { rooms: { id: string; availableBeds: number }[] } }
    ).listing.rooms.find((room) => room.id === state.roomA1);
    expect(afterRoom?.availableBeds).toBe(0);

    const bookings = await call('/api/me/bookings', { token: tokens.tenant });
    const mine = (
      bookings.body as { items: { id: string; status: string; ownerNote: string | null }[] }
    ).items.find((item) => item.id === state.bookingId);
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

  it('moderates only as admin and records each actual visibility change once', async () => {
    const path = '/api/admin/activity?kind=reviews';
    expect((await call(path, { token: tokens.ownerA })).status).toBe(403);
    const activity = await call(path, { token: tokens.admin });
    expect(activity.status).toBe(200);
    expect(activity.headers['cache-control']).toContain('no-store');
    const { items } = activity.body as { items: { id: string; status: string }[] };
    expect(items[0]?.status).toBe('published');
    const id = items[0]!.id;
    const target = '/api/admin/activity/' + id;
    const hide = { action: 'hide', reason: 'privacy concern' };
    await expect(withUser({ userId: null, role: 'anon' }, client =>
      client.query("select fn_admin_action($1,'hide','privacy concern')", [id]))).rejects.toMatchObject({ code: 'FN403' });
    expect((await call(target, { method: 'POST', token: tokens.tenant, body: hide })).status).toBe(403);
    expect((await call(target, { method: 'POST', token: tokens.admin, body: { ...hide, reason: 'free form' } })).status).toBe(400);
    const changes = await Promise.all([0, 1].map(() => call(target, { method: 'POST', token: tokens.admin, body: hide })));
    expect(changes.map(change => change.status).sort()).toEqual([200, 409]);
    expect((await call(`/api/listings/${state.listingId}`)).body).toMatchObject({ listing: { reviews: [] } });
    expect((await call(target, { method: 'POST', token: tokens.admin,
      body: { action: 'restore', reason: 'moderation reviewed' } })).status).toBe(200);
    expect((await call(`/api/listings/${state.listingId}`)).body).toMatchObject({ listing: { rating: 5, reviews: [{ id }] } });
    const events = await adminQuery('select action from moderation_events where entity_type=$1 and entity_id=$2 order by action', ['review', id]);
    expect(events).toEqual([{ action: 'hide' }, { action: 'restore' }]);
  });

  it('ends only the selected non-admin session without exposing session secrets', async () => {
    const actor = { token: tokens.admin };
    const route = '/api/admin/activity?kind=sessions';
    await expect(withUser({ userId: null, role: 'anon' }, client =>
      client.query('select * from fn_admin_sessions(null,null)'))).rejects.toMatchObject({ code: 'FN403' });
    await expect(withUser({ userId: null, role: 'anon' }, client =>
      client.query('select id from auth_sessions limit 1'))).rejects.toMatchObject({ code: '42501' });
    const session = await call('/api/auth/signin', { method: 'POST', body: { email: EMAIL.tenant, password: PASSWORD } });
    expect(session.status).toBe(200);
    const token = (session.body as { token: string }).token;
    const result = await call(route, actor);
    expect(result.status).toBe(200);
    const { items } = result.body as { items: { id: string; role: string }[] };
    expect(items.every(row => ['tenant', 'owner'].includes(row.role))).toBe(true);
    expect(JSON.stringify(items)).not.toMatch(/email|phone|token|agent|password|hash/i);
    const { id } = items[0]!;
    const target = '/api/admin/activity/' + id;
    const body = { action: 'revoke', reason: 'account request' };
    expect((await call(target, { method: 'POST', token: tokens.ownerA, body })).status).toBe(403);
    expect((await call(target, { method: 'POST', ...actor, body })).status).toBe(200);
    expect((await call('/api/auth/me', { token })).status).toBe(401);
    expect((await call('/api/auth/me', { token: tokens.tenant })).status).toBe(200);
    expect((await call(target, { method: 'POST', ...actor, body })).status).toBe(409);
    const events = await adminQuery('select action from moderation_events where entity_type=$1 and entity_id=$2', ['session', id]);
    expect(events).toEqual([{ action: 'revoke' }]);
  });

  it('reschedules atomically, protects the original date and requires fresh owner confirmation', async () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const later = new Date(Date.now() + 172800000).toISOString().slice(0, 10);
    const available = await call(`/api/owner/rooms/${state.roomA1}/availability`, {
      method: 'POST', token: tokens.ownerA, body: { availableBeds: 1 },
    });
    expect(available.status).toBe(200);
    const created = await call('/api/bookings', { method: 'POST', token: tokens.tenant,
      body: { propertyId: state.listingId, roomTypeId: state.roomA1, termsAccepted: true, visitAt: tomorrow } });
    const id = (created.body as { booking: { id: string } }).booking.id;
    const route = `/api/bookings/${id}/reschedule`;
    const change = (visitAt: string, token = tokens.tenant, termsAccepted = true) =>
      call(route, { method: 'POST', token, body: { visitAt, termsAccepted } });
    expect((await change(later, tokens.ownerB)).status).toBe(403);
    expect((await change(later, tokens.tenant, false)).status).toBe(400);
    expect((await change('2000-01-01')).status).toBe(400);
    expect((await call(`/api/owner/bookings/${id}/decision`, {
      method: 'POST', token: tokens.ownerA, body: { action: 'accept' },
    })).status).toBe(200);
    expect((await change(tomorrow)).status).toBe(400);
    expect(await adminQuery('select status from booking_requests where id = $1', [id])).toEqual([{ status: 'accepted' }]);
    const attempts = await Promise.all([change(later), change(later)]);
    expect(attempts.map(a => a.status).sort()).toEqual([200, 409]);
    const { bookingId } = attempts.find(a => a.status === 200)!.body as { bookingId: string };
    expect(await adminQuery('select status, visit_at::text as day from booking_requests where id = $1', [bookingId]))
      .toEqual([{ status: 'requested', day: later }]);
    expect(await adminQuery('select available_beds from room_types where id = $1', [state.roomA1]))
      .toEqual([{ available_beds: 1 }]);
    expect((await call(`/api/bookings/${bookingId}/cancel`, { method: 'POST', token: tokens.tenant })).status).toBe(200);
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
    const room = (
      listing.body as { listing: { rooms: { id: string; availableBeds: number }[] } }
    ).listing.rooms.find((item) => item.id === state.roomA1);
    expect(room?.availableBeds).toBe(1);
  });
});

describe('uploads and account recovery', () => {
  it('accepts a real image and refuses non-images', async () => {
    const jpeg = await readFile(new URL('../db/seed-assets/single-room.jpg', import.meta.url));
    const good = await call(`/api/owner/properties/${state.listingId}/photos`, {
      method: 'POST',
      token: tokens.ownerA,
      payload: multipart('----photo', 'room.jpg', 'image/jpeg', jpeg),
      headers: { 'content-type': 'multipart/form-data; boundary=----photo' },
    });
    expect(good.status).toBe(200);
    const path = '/api' + (good.body as { url: string }).url;
    expect((await call(path)).status).toBe(404);
    expect((await call(path, { token: tokens.ownerA })).status).toBe(200);
    expect((await call(path, { token: tokens.ownerB })).status).toBe(404);
    expect((await call(`${path}?w=320&f=webp`)).status).toBe(404);
    const pending = await call(`${path}?w=320&f=webp`, { token: tokens.ownerA });
    expect(pending.status).toBe(200);
    expect(pending.headers['cache-control']).toBe('private, no-store');
    expect((await call(`${path}?w=320&f=webp`, { token: tokens.ownerB })).status).toBe(404);
    const approve = await call(`/api/admin/listings/${state.listingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'approve' },
    });
    expect(approve.status).toBe(200);
    expect((await call(path)).status).toBe(200);

    const rendition = await app.inject({ url: `${path}?w=320&f=webp` });
    expect(rendition.statusCode).toBe(200);
    expect(rendition.headers['content-type']).toBe('image/webp');
    expect(rendition.headers['cache-control']).toBe('public, max-age=300, must-revalidate');
    const renditionMetadata = await sharp(rendition.rawPayload).metadata();
    expect(renditionMetadata.width).toBeLessThanOrEqual(320);
    expect(renditionMetadata.height).toBeLessThanOrEqual(320);
    expect(rendition.rawPayload.byteLength).toBeLessThan(jpeg.byteLength);

    const privateRendition = await call(`${path}?w=640&f=jpeg`, { token: tokens.ownerA });
    expect(privateRendition.status).toBe(200);
    expect(privateRendition.headers['content-type']).toBe('image/jpeg');
    expect(privateRendition.headers['cache-control']).toBe('private, no-store');
    const publicOwnerRendition = await call(`${path}?w=320&f=webp`, { token: tokens.ownerB });
    expect(publicOwnerRendition.status).toBe(200);
    expect(publicOwnerRendition.headers['cache-control']).toBe('private, no-store');
    expect((await call(`${path}?w=9999&f=webp`)).status).toBe(400);
    expect((await call(`${path}?w=320&w=160&f=jpeg`)).status).toBe(400);
    expect((await call(`${path}?w=3.2e2&f=webp`)).status).toBe(400);
    expect((await call(`${path}?w=320`)).status).toBe(400);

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

  it('quarantines only old unreferenced uploads after a matching dry run', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'fnpg-orphans-'));
    const [photo] = await adminQuery<{ storage_path: string }>(
      'select storage_path from property_photos where property_id = $1 limit 1', [state.listingId],
    );
    const folder = path.join(root, state.listingId!);
    const pending = state.listingId + '/' + randomUUID() + '.png';
    const jobId = randomUUID();
    const orphan = state.listingId + '/' + randomUUID() + '.jpg';
    const fresh = state.listingId + '/' + randomUUID() + '.jpg';
    const document = state.listingId + '/' + randomUUID() + '.png';
    const docId = randomUUID();
    const old = new Date(Date.now() - 48 * 3600_000);
    try {
      await mkdir(folder);
      await adminQuery('insert into account_deletion_jobs(id, file_paths) values ($1, $2)', [jobId, [pending]]);
      await adminQuery(
        `insert into owner_documents(id, owner_id, doc_type, reference, storage_path)
         select $1, owner_id, 'property_proof', 'fixture', $2 from properties where id = $3`,
        [docId, document, state.listingId],
      );
      const preserved = [pending, photo!.storage_path, document, state.listingId + '/notes.txt'];
      for (const ref of [...preserved, orphan, fresh]) {
        const file = path.join(root, ref);
        await writeFile(file, 'fixture');
        if (ref !== fresh) await utimes(file, old, old);
      }
      const preview = await reconcileUploads(root);
      expect(preview.count).toBe(1);
      await expect(reconcileUploads(root, '0'.repeat(64))).rejects.toThrow('Plan changed');
      expect(await readFile(path.join(root, orphan), 'utf8')).toBe('fixture');
      const result = await reconcileUploads(root, preview.plan);
      await expect(readFile(path.join(root, orphan))).rejects.toMatchObject({ code: 'ENOENT' });
      expect(await readFile(path.join(root, result.quarantine!, orphan), 'utf8')).toBe('fixture');
      for (const ref of [...preserved, fresh]) expect(await readFile(path.join(root, ref), 'utf8')).toBe('fixture');
      expect((await reconcileUploads(root)).count).toBe(0);
    } finally {
      await adminQuery('delete from owner_documents where id = $1', [docId]);
      await adminQuery('delete from account_deletion_jobs where id = $1', [jobId]);
      await rm(root, { recursive: true, force: true });
    }
  });

  it('serves an owner their full listing and reorders photos safely', async () => {
    const jpeg = await readFile(new URL('../db/seed-assets/single-room.jpg', import.meta.url));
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
    const approve = await call(`/api/admin/listings/${state.listingId}/decision`, {
      method: 'POST',
      token: tokens.admin,
      body: { action: 'approve' },
    });
    expect(approve.status).toBe(200);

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
    expect((otherOwner.body as { items: { id: string }[] }).items.map((item) => item.id)).not.toContain(
      unread!.id,
    );

    const all = await call('/api/me/notifications/read-all', {
      method: 'POST',
      token: tokens.ownerB,
    });
    expect(all.status).toBe(200);
    const cleared = await call('/api/me/notifications', { token: tokens.ownerB });
    expect((cleared.body as { unread: number }).unread).toBe(0);
  });

  it('keeps an owner signup pending after an SMTP connection failure and allows one manual resend', async () => {
    const email = 'owner.pending@example.test';
    const headers = { 'x-findnearpg-client': 'web', host: 'owner.localhost:3000', origin: 'http://owner.localhost:3000' };
    const post = (path: string, body: unknown) => call('/api/auth/' + path, { method: 'POST', headers, body });
    const previous = config.smtpUrl;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const connect = vi.spyOn(nodemailer, 'createTransport').mockImplementation(() => {
      throw Object.assign(new Error('private provider transcript'), { code: 'ECONNECTION' });
    });
    try {
      config.smtpUrl = 'smtps://mail.example.test:465';
      const response = await post('signup', { email, fullName: 'Pending Owner', password: PASSWORD, role: 'owner' });
      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ code: 'mail_unconfirmed' });
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toContain('private');
      expect(log).toHaveBeenCalledExactlyOnceWith(
        '{"event":"mail_delivery_unconfirmed","stage":"smtp","code":"ECONNECTION"}',
      );
      expect(connect).toHaveBeenCalledTimes(1);
    } finally {
      config.smtpUrl = previous;
      connect.mockRestore();
      log.mockRestore();
    }
    expect((await post('signin', { email, password: PASSWORD })).status).toBe(401);
    const resend = () => post('otp/request', { email, purpose: 'signup_verify' });
    expect((await resend()).status).toBe(429);
    expect(await adminQuery('select 1 from mail_outbox where to_email = $1', [email])).toHaveLength(0);
    await adminQuery("update email_tokens set created_at = now() - interval '1 minute' where email = $1", [email]);
    expect((await resend()).status).toBe(200);
    const verified = await post('otp/verify', { email, code: await latestOtp(email) });
    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({ user: { role: 'owner', ownerStatus: 'draft', emailVerified: true } });
    expect(verified.headers['set-cookie']).toMatch(/^fnpg_owner=/);
  });

  it('keeps unconfirmed recovery delivery indistinguishable from an unknown account without replay', async () => {
    const send = vi.spyOn(mailer, 'sendMail').mockRejectedValue(new ApiError(503, 'private', 'mail_unconfirmed'));
    try {
      const request = (email: string) => call('/api/auth/otp/request', {
        method: 'POST', body: { email, purpose: 'password_reset' },
      });
      const known = await request(EMAIL.ownerB);
      const missing = await request('absent@example.test');
      expect(known.status).toBe(200);
      expect(missing.status).toBe(known.status);
      expect(known.body).toEqual(missing.body);
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      send.mockRestore();
    }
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

    const listing = await adminQuery<{ id: string }>(
      "select id from properties where status = 'approved' and archived_at is null order by created_at limit 1",
    );
    const propertyId = listing[0]!.id;

    await adminQuery(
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
    expect(
      (
        await adminQuery<{ n: string }>(
          'select count(*)::text as n from email_tokens where lower(email) = lower($1)',
          [email],
        )
      )[0]!.n,
    ).toBe('1');

    await adminQuery(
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

    await adminQuery(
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

  it('serializes simultaneous guest tickets for one address', async () => {
    const send = (email: string) =>
      call('/api/support', {
        method: 'POST',
        body: { email, category: 'account', message: 'Please help me change my account email.' },
      });
    const results = await Promise.all([send('CASE@example.test'), send('case@example.test')]);
    expect(results.map((item) => item.status).sort()).toEqual([200, 429]);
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

    const stored = await adminQuery<{ n: string }>(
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
    const stored = await adminQuery<{ user_id: string | null }>(
      'select user_id from support_requests where lower(email) = lower($1) order by created_at desc limit 1',
      [email],
    );
    expect(stored[0]!.user_id).not.toBeNull();
  });
});

describe('release regressions', () => {
  it('redeems an OTP once under concurrency and rolls back signup on cooldown', async () => {
    const email = 'parallel@example.test';
    const input = { email, role: 'tenant', password: PASSWORD, fullName: 'Expected name' };
    const signup = await call('/api/auth/signup', { method: 'POST', body: input });
    expect(signup.status).toBe(200);
    const second = await call('/api/auth/signup', {
      method: 'POST',
      body: { ...input, fullName: 'Unexpected' },
    });
    expect(second.status).toBe(429);
    const code = await latestOtp(email);
    const verify = () => call('/api/auth/otp/verify', { method: 'POST', body: { email, code } });
    const results = await Promise.all([verify(), verify()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(results.find((r) => r.status === 200)?.body).toMatchObject({
      user: { role: 'tenant', fullName: 'Expected name' },
    });
  });

  it('commits failed code attempts and blocks the sixth attempt', async () => {
    const email = 'attempts@example.test';
    await call('/api/auth/signup', {
      method: 'POST',
      body: { email, role: 'tenant', password: PASSWORD, fullName: 'Renter B' },
    });
    const code = await latestOtp(email);
    for (let i = 0; i < 5; i++) {
      const r = await call('/api/auth/otp/verify', {
        method: 'POST',
        body: { email, code: code === '000000' ? '111111' : '000000' },
      });
      expect(r.body).toMatchObject({ details: { attemptsLeft: 4 - i } });
    }
    const r = await call('/api/auth/otp/verify', { method: 'POST', body: { email, code } });
    expect(r.status).toBe(429);
  });

  it('isolates installed app logins, bearer tokens, web cookies and device alerts', async () => {
    const tenant = { 'x-findnearpg-client': 'app-tenant' };
    const owner = { 'x-findnearpg-client': 'app-owner' };
    const login = (headers: Record<string, string>, email: string) =>
      call('/api/auth/signin', { method: 'POST', headers, body: { email, password: PASSWORD } });
    expect((await login(tenant, EMAIL.ownerB)).status).toBe(403);
    expect((await login(owner, EMAIL.tenant)).status).toBe(403);
    expect((await login(owner, EMAIL.admin)).status).toBe(403);
    const signed = await login(owner, EMAIL.ownerB);
    expect(signed.status).toBe(200);
    expect(signed.headers['set-cookie']).toBeUndefined();
    const { token } = signed.body as { token: string };
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await call('/api/auth/me', { token, headers: owner })).status).toBe(200);
    expect((await call('/api/auth/me', { token, headers: tenant })).status).toBe(401);
    expect((await call('/api/auth/me', { token })).status).toBe(401);
    expect((await call('/api/me/shortlist', { token, headers: owner })).status).toBe(403);
    expect((await call('/api/auth/me', { headers: {
      host: 'owner.localhost:3000', 'x-findnearpg-client': 'web', cookie: 'fnpg_owner=' + token,
    } })).status).toBe(401);
    expect((await call('/api/auth/signup', { method: 'POST', headers: tenant,
      body: { email: 'wrong-app@example.com', fullName: 'New Owner', role: 'owner', password: PASSWORD },
    })).status).toBe(403);
    const dir = await mkdtemp(path.join(tmpdir(), 'fnpg-push-'));
    const file = path.join(dir, 'test.json');
    const digest = hashSecret('app:owner:' + token);
    const address = 'ExpoPushToken[test-fixture]';
    await writeFile(file, JSON.stringify({ address, digest, since: new Date(0).toISOString() }));
    const sent: string[] = [];
    const deliver = async (value: string) => { sent.push(value); return true; };
    try {
      await adminQuery(`insert into notifications(user_id, kind, title, body)
        select user_id, 'test_alert', 'Test', 'Private fixture' from auth_sessions where token_hash = $1`, [digest]);
      await notifyDevice(file, deliver);
      await notifyDevice(file, deliver);
      expect(sent).toEqual([address]);
      expect((await call('/api/auth/logout', { method: 'POST', token, headers: owner })).status).toBe(200);
      await notifyDevice(file, deliver);
      await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
      expect((await call('/api/auth/me', { token, headers: owner })).status).toBe(401);
    } finally {
      await adminQuery("delete from notifications where kind = 'test_alert'");
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('protects browser sessions with HttpOnly cookies and explicit browser requests', async () => {
    const headers = { 'x-findnearpg-client': 'web', host: 'admin.localhost:3000', origin: 'http://admin.localhost:3000' };
    const signed = await app.inject({
      method: 'POST',
      url: '/api/auth/signin',
      headers,
      payload: { email: EMAIL.admin, password: PASSWORD },
    });
    expect(signed.json().token).toBe('cookie');
    const raw = String(signed.headers['set-cookie']);
    expect(raw).toContain('HttpOnly');
    expect(raw).toContain('SameSite=Strict');
    expect(raw).toMatch(/^fnpg_admin=/);
    expect(raw).not.toMatch(/domain=/i);
    const cookie = raw.split(';')[0]!;
    expect((await call('/api/admin/stats', { headers: { cookie } })).status).toBe(401);
    expect((await call('/api/admin/stats', { headers: { cookie, ...headers } })).status).toBe(200);
    expect((await call('/api/owner/dashboard', { headers: { cookie, ...headers } })).status).toBe(403);
    expect((await call('/api/me/shortlist', { headers: { cookie, ...headers } })).status).toBe(403);
    const renter = { host: 'localhost:3000', origin: 'http://localhost:3000', 'x-findnearpg-client': 'web' };
    expect((await call('/api/auth/me', { headers: { ...renter, cookie: cookie.replace('fnpg_admin', 'fnpg_tenant') } })).status).toBe(401);
    expect((await call('/api/auth/me', { token: cookie.split('=')[1] })).status).toBe(401);
    expect((await call('/api/auth/logout', { method: 'POST', headers: { ...headers, cookie, origin: renter.origin } })).status).toBe(403);
    expect((await call('/api/auth/me', { headers: { ...headers, cookie } })).status).toBe(200);
    await call('/api/auth/logout', { method: 'POST', headers: { cookie, ...headers } });
    expect((await call('/api/auth/me', { headers: { cookie, ...headers } })).status).toBe(401);
  });

  it('keeps credentials, registration and reset codes on the intended site', async () => {
    const owner = { host: 'owner.localhost:3000', origin: 'http://owner.localhost:3000', 'x-findnearpg-client': 'web' };
    const renter = { host: 'localhost:3000', origin: 'http://localhost:3000', 'x-findnearpg-client': 'web' };
    const admin = { host: 'admin.localhost:3000', origin: 'http://admin.localhost:3000', 'x-findnearpg-client': 'web' };
    const email = 'portal-owner@example.test';
    const body = { email, role: 'owner', fullName: 'Portal Owner', password: PASSWORD };
    const post = (path: string, headers: Record<string, string>, body: unknown) =>
      call('/api/auth/' + path, { method: 'POST', headers, body });
    for (const headers of [admin, renter, { ...owner, host: 'unknown.example' }]) {
      expect((await post('signup', headers, body)).status).toBe(403);
    }
    expect((await post('signup', owner, body)).status).toBe(200);
    expect((await post('signup', renter, { ...body, role: 'tenant' })).status).toBe(409);
    const verify = { email, code: await latestOtp(email) };
    expect((await post('otp/verify', renter, verify)).status).toBe(400);
    expect((await post('otp/verify', owner, verify)).status).toBe(200);
    const wrong = await post('signin', renter, { email, password: PASSWORD });
    expect(wrong.status).toBe(403);
    expect(wrong.headers['set-cookie']).toBeUndefined();
    const reset = { email, purpose: 'password_reset' };
    expect((await post('otp/request', admin, reset)).status).toBe(200);
    expect(await latestOtp(email)).toBe(verify.code);
    expect((await post('otp/request', owner, reset)).status).toBe(200);
    const recovery = { email, code: await latestOtp(email), password: 'ChangedPassword456!' };
    expect((await post('recover', renter, recovery)).status).toBe(400);
    expect((await post('recover', owner, recovery)).status).toBe(200);
  });

  it('reports malformed requests without leaking SQL details', async () => {
    const malformed = await call('/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(malformed.status).toBe(400);
    const bad = await call('/api/listings/not-a-uuid');
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).not.toMatch(/syntax|postgres|uuid/i);
    expect((await call('/api/dev/outbox')).status).toBe(404);
  });

  it('keeps renter history while a live edit is reviewed and preserves omitted fields', async () => {
    const signin = await call('/api/auth/signin', {
      method: 'POST',
      body: { email: EMAIL.ownerA, password: 'NewBrightRoom456!' },
    });
    const token = (signin.body as { token: string }).token;
    const propertyPath = '/api/owner/properties/' + state.listingId;
    expect((await call(propertyPath, { token })).body).toMatchObject({
      listing: { pin: { lat: 12.935, lng: 77.622 } },
    });
    expect((await call(propertyPath, {
      method: 'PATCH', token, body: { pin: { lat: 99, lng: 1 } },
    })).status).toBe(400);
    const original = await call('/api/listings/' + state.listingId);
    const before = (original.body as { listing: { amenities: string[] } }).listing;
    const moved = await call(propertyPath, {
      method: 'PATCH', token, body: { pin: { lat: 12.99, lng: 77.61 } },
    });
    expect(moved.body).toMatchObject({ listing: { status: 'pending' } });
    expect((await call('/api/search?map=1&city=Bengaluru')).body).toMatchObject({ zones: [] });
    const edit = await call('/api/owner/properties/' + state.listingId, {
      method: 'PATCH',
      token,
      body: { title: 'Owner revised room title' },
    });
    expect(edit.status).toBe(200);
    expect(edit.body).toMatchObject({ listing: { status: 'pending', amenities: before.amenities } });
    expect((await call('/api/listings/' + state.listingId)).status).toBe(404);
    const history = await call('/api/me/bookings', { token: tokens.tenant });
    expect(history.status).toBe(200);
    expect(history.body).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ propertyId: state.listingId, isLive: false }),
      ]),
    });
  });

  it('refuses to remove the final room from an editable listing', async () => {
    const owner = tokenFor('ownerB');
    const detail = await call('/api/owner/properties/' + state.pendingListingId, { token: owner });
    const id = (detail.body as { listing: { rooms: { id: string }[] } }).listing.rooms[0]!.id;
    expect((await call('/api/owner/rooms/' + id, { method: 'DELETE', token: owner })).status).toBe(400);
  });

  it('rehashes a legacy password after a successful sign-in', async () => {
    const email = 'rehash.regression@example.test';
    const salt = randomBytes(16).toString('hex');
    const derived = (await scrypt(PASSWORD, salt, 64)) as Buffer;
    const legacy = `scrypt$${salt}$${derived.toString('hex')}`;
    await adminQuery(
      `insert into app_users(email, full_name, role, password_hash, email_verified_at)
       values ($1, 'Legacy Password', 'tenant', $2, now())`,
      [email, legacy],
    );
    const signin = (password: string) => call('/api/auth/signin', { method: 'POST', body: { email, password } });
    expect((await signin(PASSWORD + '-wrong')).status).toBe(401);
    const [unchanged] = await adminQuery<{ same: boolean }>(
      'select password_hash = $2 as same from app_users where email = $1', [email, legacy],
    );
    expect(unchanged?.same).toBe(true);
    expect((await signin(PASSWORD)).status).toBe(200);
    const [stored] = await adminQuery<{ password_hash: string }>(
      'select password_hash from app_users where email = $1', [email],
    );
    expect(stored?.password_hash).toMatch(/^scrypt\$v2\$16384\$8\$5\$/);
    expect((await signin(PASSWORD)).status).toBe(200);
    const [stable] = await adminQuery<{ same: boolean }>(
      'select password_hash = $2 as same from app_users where email = $1', [email, stored?.password_hash],
    );
    expect(stable?.same).toBe(true);
  });
});

describe('account deletion and operational queues', () => {
  it('deletes associated data, revokes sessions, removes owner files and preserves anonymous receipts', async () => {
    const suffix = randomUUID();
    const ownerEmail = `deletion-owner-${suffix}@example.test`;
    const historyEmail = `history-tenant-${suffix}@example.test`;
    const deletingEmail = `deleting-tenant-${suffix}@example.test`;
    const ownerToken = await signUpAndVerify(ownerEmail, 'Deletion Owner', 'owner');
    const historyToken = await signUpAndVerify(historyEmail, 'History Tenant', 'tenant');
    const deletingToken = await signUpAndVerify(deletingEmail, 'Deleting Tenant', 'tenant');
    const [owner] = await adminQuery<{ id: string }>('select id from app_users where email = $1', [ownerEmail]);
    const [deletingTenant] = await adminQuery<{ id: string }>('select id from app_users where email = $1', [deletingEmail]);
    const propertyId = randomUUID();
    const roomId = randomUUID();
    const photoId = randomUUID();
    const documentId = randomUUID();
    const relativePhoto = `${owner!.id}/${photoId}.jpg`;
    const relativeDocument = `${owner!.id}/${documentId}.png`;
    const ownerDirectory = `${config.uploadDir}/${owner!.id}`;
    await mkdir(ownerDirectory, { recursive: true });
    await writeFile(`${ownerDirectory}/${photoId}.jpg`, Buffer.from('synthetic account deletion photo'));
    await writeFile(`${ownerDirectory}/${documentId}.png`, Buffer.from('synthetic account deletion document'));
    await adminQuery(
      `insert into properties(id, owner_id, title, description, address, city, area, gender_policy, status, published_at)
       values ($1, $2, 'Deletion rehearsal PG', 'Synthetic test fixture', '5 Fixture Road', 'Bengaluru', 'Koramangala', 'coed', 'approved', now())`,
      [propertyId, owner!.id],
    );
    await adminQuery(
      `insert into room_types(id, property_id, name, sharing, monthly_rent, deposit, total_beds, available_beds)
       values ($1, $2, 'Single room', 1, 25000, 10000, 2, 2)`,
      [roomId, propertyId],
    );
    await adminQuery(
      'insert into property_photos(id, property_id, storage_path, alt_text, is_cover) values ($1,$2,$3,$4,true)',
      [photoId, propertyId, relativePhoto, 'Synthetic room photo'],
    );
    await adminQuery(
      'insert into owner_documents(id, owner_id, doc_type, reference, storage_path) values ($1,$2,$3,$4,$5)',
      [documentId, owner!.id, 'id_proof', 'Synthetic deletion fixture', relativeDocument],
    );

    const historyBooking = await call('/api/bookings', {
      method: 'POST', token: historyToken,
      body: { propertyId, roomTypeId: roomId, termsAccepted: true, message: 'History receipt fixture' },
    });
    expect(historyBooking.status).toBe(200);
    const historyBookingId = (historyBooking.body as { booking: { id: string } }).booking.id;
    expect((await call(`/api/owner/bookings/${historyBookingId}/decision`, {
      method: 'POST', token: ownerToken, body: { action: 'accept' },
    })).status).toBe(200);

    const deletingBooking = await call('/api/bookings', {
      method: 'POST', token: deletingToken,
      body: { propertyId, roomTypeId: roomId, termsAccepted: true, message: 'Tenant deletion fixture' },
    });
    expect(deletingBooking.status).toBe(200);
    const deletingBookingId = (deletingBooking.body as { booking: { id: string } }).booking.id;
    expect((await call(`/api/owner/bookings/${deletingBookingId}/decision`, {
      method: 'POST', token: ownerToken, body: { action: 'accept' },
    })).status).toBe(200);
    expect((await call('/api/me/shortlist', { method: 'POST', token: deletingToken, body: { propertyId } })).status).toBe(200);
    expect((await call('/api/support', {
      method: 'POST', token: deletingToken,
      body: { email: deletingEmail, category: 'account', message: 'Synthetic deletion support request.' },
    })).status).toBe(200);

    const wrongPassword = await call('/api/auth/me/account', {
      method: 'DELETE', token: deletingToken,
      body: { password: 'wrong-password', confirmation: 'DELETE MY ACCOUNT' },
    });
    expect(wrongPassword.status).toBe(401);
    expect((await call('/api/auth/me', { token: deletingToken })).status).toBe(200);

    const tenantDeletion = await call('/api/auth/me/account', {
      method: 'DELETE', token: deletingToken,
      body: { password: PASSWORD, confirmation: 'DELETE MY ACCOUNT' },
    });
    expect(tenantDeletion.status).toBe(200);
    const tenantJob = tenantDeletion.body as { requestId: string; status: string };
    expect(tenantJob.status).toBe('completed');
    expect((await call('/api/auth/me', { token: deletingToken })).status).toBe(401);
    const [tenantBooking] = await adminQuery<{ tenant_id: string | null; status: string; message: string | null }>(
      'select tenant_id,status,message from booking_requests where id = $1', [deletingBookingId],
    );
    expect(tenantBooking).toEqual({ tenant_id: null, status: 'cancelled', message: null });
    expect(await adminQuery('select id from support_requests where email = $1', [deletingEmail])).toHaveLength(0);
    expect(await adminQuery('select id from shortlists where tenant_id = $1', [deletingTenant!.id])).toHaveLength(0);
    const ownerReceipts = await call('/api/owner/bookings', { token: ownerToken });
    expect(ownerReceipts.body).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({
        id: deletingBookingId, status: 'cancelled', tenantName: 'Former tenant', tenantPhone: null,
      })]),
    });

    const ownerDeletion = await call('/api/auth/me/account', {
      method: 'DELETE', token: ownerToken,
      body: { password: PASSWORD, confirmation: 'DELETE MY ACCOUNT' },
    });
    expect(ownerDeletion.status).toBe(200);
    const ownerJob = ownerDeletion.body as { requestId: string; status: string };
    expect(ownerJob.status).toBe('completed');
    await expect(readFile(`${ownerDirectory}/${photoId}.jpg`)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(`${ownerDirectory}/${documentId}.png`)).rejects.toMatchObject({ code: 'ENOENT' });
    expect((await call('/api/auth/me', { token: ownerToken })).status).toBe(401);
    const [ownerBooking] = await adminQuery<{ tenant_id: string | null; room_type_id: string | null; status: string; owner_note: string | null }>(
      'select tenant_id,room_type_id,status,owner_note from booking_requests where id = $1', [historyBookingId],
    );
    expect(ownerBooking).toEqual({ tenant_id: expect.any(String), room_type_id: null, status: 'declined', owner_note: null });
    const [archived] = await adminQuery<{ owner_id: string | null; title: string; status: string }>(
      'select owner_id,title,status from properties where id = $1', [propertyId],
    );
    expect(archived).toEqual({ owner_id: null, title: 'Removed listing', status: 'archived' });
    const retained = await call('/api/me/bookings', { token: historyToken });
    expect(retained.body).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({
        id: historyBookingId, status: 'declined', propertyTitle: 'Removed listing',
        roomTypeName: 'Room option removed', isLive: false,
      })]),
    });
    expect((await call('/api/auth/account-deletion/status', {
      method: 'POST', body: { requestId: ownerJob.requestId },
    })).body).toMatchObject({ status: 'completed' });
  });

  it('paginates unresolved moderation and support queues beyond 100 rows', async () => {
    const ownerIds = Array.from({ length: 101 }, () => randomUUID());
    const propertyIds = Array.from({ length: 101 }, () => randomUUID());
    await adminQuery(
      `insert into app_users(id,email,full_name,role,email_verified_at)
       select owner_id, 'page-' || owner_id::text || '@fixture.invalid', 'Pagination Owner', 'owner', now()
       from unnest($1::uuid[]) as owners(owner_id)`, [ownerIds],
    );
    await adminQuery(
      `insert into owner_profiles(user_id,business_name,contact_phone,city,area,verification_status,submitted_at)
       select owner_id,'Pagination PG','9800000000','Bengaluru','Koramangala','pending',now()
       from unnest($1::uuid[]) as owners(owner_id)`, [ownerIds],
    );
    await adminQuery(
      `insert into properties(id,owner_id,title,address,city,area,gender_policy,status,submitted_at)
       select property_id,owner_id,'Pagination listing','1 Queue Road','Bengaluru','Koramangala','coed','pending',now()
       from unnest($1::uuid[],$2::uuid[]) as items(property_id,owner_id)`, [propertyIds,ownerIds],
    );
    const roomIds = propertyIds.map(() => randomUUID());
    await adminQuery(
      `insert into room_types(id,property_id,name,sharing,monthly_rent,deposit,total_beds,available_beds)
       select room_id,property_id,'Single',1,10000,0,1,1
       from unnest($1::uuid[],$2::uuid[]) as rooms(room_id,property_id)`, [roomIds,propertyIds],
    );
    const first = await call('/api/admin/queue', { token: tokens.admin });
    expect(first.status).toBe(200);
    const firstPage = first.body as { owners: { id: string }[]; properties: { id: string }[]; ownersNextCursor: string; propertiesNextCursor: string };
    expect(firstPage.owners).toHaveLength(100);
    expect(firstPage.properties).toHaveLength(100);
    expect(firstPage.ownersNextCursor).toBeTruthy();
    expect(firstPage.propertiesNextCursor).toBeTruthy();
    const ownerSeen = new Set(firstPage.owners.map((item) => item.id));
    const propertySeen = new Set(firstPage.properties.map((item) => item.id));
    let ownerCursor: string | null = firstPage.ownersNextCursor;
    let propertyCursor: string | null = firstPage.propertiesNextCursor;
    for (let page = 0; page < 5 && (ownerCursor || propertyCursor); page++) {
      const params = new URLSearchParams();
      if (ownerCursor) params.set('ownerCursor', ownerCursor);
      if (propertyCursor) params.set('propertyCursor', propertyCursor);
      const next = await call('/api/admin/queue?' + params, { token: tokens.admin });
      expect(next.status).toBe(200);
      const pageBody = next.body as {
        owners: { id: string }[]; properties: { id: string }[];
        ownersNextCursor: string | null; propertiesNextCursor: string | null;
      };
      pageBody.owners.forEach((item) => ownerSeen.add(item.id));
      pageBody.properties.forEach((item) => propertySeen.add(item.id));
      ownerCursor = pageBody.ownersNextCursor;
      propertyCursor = pageBody.propertiesNextCursor;
    }
    expect(ownerIds.every((id) => ownerSeen.has(id))).toBe(true);
    expect(propertyIds.every((id) => propertySeen.has(id))).toBe(true);

    const supportIds = Array.from({ length: 101 }, () => randomUUID());
    await adminQuery(
      `insert into support_requests(id,email,category,message)
       select id,'page-' || id::text || '@fixture.invalid','other','Pagination fixture'
       from unnest($1::uuid[]) as records(id)`, [supportIds],
    );
    const supportFirst = await call('/api/admin/support?status=open', { token: tokens.admin });
    const supportFirstPage = supportFirst.body as { items: { id: string }[]; nextCursor: string | null };
    expect(supportFirstPage.items).toHaveLength(100);
    expect(supportFirstPage.nextCursor).toBeTruthy();
    const supportSecond = await call('/api/admin/support?' + new URLSearchParams({
      status: 'open', cursor: supportFirstPage.nextCursor!,
    }), { token: tokens.admin });
    const supportSecondPage = supportSecond.body as { items: { id: string }[] };
    const seen = new Set([...supportFirstPage.items, ...supportSecondPage.items].map((item) => item.id));
    expect(supportIds.every((id) => seen.has(id))).toBe(true);
  });
});
