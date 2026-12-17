import { latLngToCell } from 'h3-js';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  availabilitySchema,
  bookingDecisionSchema,
  ownerVerificationSchema,
  photoOrderSchema,
  propertyInputSchema,
  roomTypeInputSchema,
  type PropertyInput,
} from '@findnearpg/shared';
import { requireOwner } from '../auth.js';
import type { ApiServices } from '../photo-services.js';
import { batch, statement, guard } from '../db.js';
import * as db from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { iso, parse } from '../http.js';
import {
  BOOKING_FIELDS,
  BOOKING_FROM,
  LISTING_FIELDS,
  LISTING_FROM,
  mapBooking,
  mapDetail,
  mapListing,
  mapOwnerProfile,
  mapReview,
  type BookingRow,
  type ListingRow,
  type OwnerProfileRow,
  type ReviewRow,
  type RoomRow,
} from '../sql.js';

const propertyCreateSchema = propertyInputSchema.extend({
  rooms: z.array(roomTypeInputSchema).min(1, 'Add at least one room type').max(10),
});

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, { ext: string; signature: (buf: Buffer) => boolean }> = {
  'image/jpeg': {
    ext: 'jpg',
    signature: (buf) => buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  'image/png': {
    ext: 'png',
    signature: (buf) =>
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  'image/webp': {
    ext: 'webp',
    signature: (buf) =>
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

async function ownProperty(propertyId: string, userId: string) {
  const rows = await db.query<{ id: string; owner_id: string; status: string }>(
    'select id, owner_id, status from properties where id = ?1 and owner_id = ?2',
    [propertyId, userId],
  );
  const property = rows.rows[0];
  if (!property) throw notFound('Listing not found on your account');
  return property;
}

async function decideBooking(id: string, owner: string, status: 'accepted' | 'declined' | 'completed', note?: string) {
  const result = await db.query(`update booking_requests set status = ?3,
    decided_at = case when ?3 = 'completed' then decided_at else ${now} end,
    completed_at = case when ?3 = 'completed' then ${now} end,
    owner_note = case when ?3 = 'completed' then owner_note else nullif(trim(?4),'') end
    where id = ?1 and property_id in (select id from properties where owner_id = ?2)
      and ((status = 'requested' and ?3 in ('accepted','declined')) or
           (status = 'accepted' and ?3 in ('completed','declined')))`, [id,owner,status,note ?? null]);
  if (!result.rowCount) {
    const own = await db.query(`select 1 from booking_requests b join properties p on p.id = b.property_id
      where b.id = ?1 and p.owner_id = ?2`, [id,owner]);
    if (!own.rowCount) throw forbidden('Not your listing');
    throw conflict('This request has already changed');
  }
}

export async function ownerRoutes(app: FastifyInstance, services: ApiServices) {
  app.get('/owner/profile', async (request) => {
    const user = await requireOwner(request);
    const rows = await (async () => {
      const profile = await db.query<OwnerProfileRow>(
        'select * from owner_profiles where user_id = ?1',
        [user.id],
      );
      const documents = await db.query<{
        id: string;
        doc_type: string;
        reference: string;
        created_at: Date;
      }>(
        'select id, doc_type, reference, created_at from owner_documents where owner_id = ?1 order by created_at desc',
        [user.id],
      );
      return { profile: profile.rows[0] ?? null, documents: documents.rows };
    })();
    return {
      profile: rows.profile ? mapOwnerProfile(rows.profile) : null,
      documents: rows.documents.map((doc) => ({
        id: doc.id,
        docType: doc.doc_type,
        reference: doc.reference,
        createdAt: iso(doc.created_at),
      })),
    };
  });

  app.post('/owner/verification', async (request) => {
    const user = await requireOwner(request);
    const input = parse(ownerVerificationSchema, request.body);
    if (!input.documents.length) throw badRequest('Attach at least one verification document');
    await batch([
      statement('delete from owner_documents where owner_id = ?1', [user.id]),
      ...input.documents.map(doc => statement(
        'insert into owner_documents (owner_id, doc_type, reference) values (?1,?2,?3)',
        [user.id,doc.docType,doc.reference])),
      statement(`insert into owner_profiles (user_id,business_name,contact_phone,whatsapp,city,area,bio,verification_status,submitted_at)
        values (?1,?2,?3,?4,?5,?6,?7,'pending',${now})
        on conflict(user_id) do update set business_name = excluded.business_name, contact_phone = excluded.contact_phone,
          whatsapp = excluded.whatsapp, city = excluded.city, area = excluded.area, bio = excluded.bio,
          verification_status = case when verification_status = 'approved' then 'approved' else 'pending' end,
          submitted_at = ${now}, rejection_reason = null`,
      [user.id,input.businessName,input.contactPhone,input.whatsapp || null,input.city,input.area,input.bio || null]),
      statement(`insert into moderation_events(entity_type,entity_id,actor_id,action)
        values ('owner_profile',?1,?1,'submit')`,[user.id]),
    ]);
    const [profile] = await db.adminQuery<OwnerProfileRow>('select * from owner_profiles where user_id = ?1',[user.id]);
    if (!profile) throw notFound('Owner not found');
    return { profile: mapOwnerProfile(profile) };
  });

  app.get('/owner/dashboard', async (request) => {
    const user = await requireOwner(request);
    const rows = await (async () => {
      const counts = await db.query<{
        live: string;
        pending: string;
        drafts: string;
        open_requests: string;
        unread: string;
        rating: number | null;
        review_count: string;
      }>(
        `select
          (select count(*) from properties where owner_id = ?1 and status = 'approved') as live,
          (select count(*) from properties where owner_id = ?1 and status = 'pending') as pending,
          (select count(*) from properties where owner_id = ?1 and status in ('draft','rejected')) as drafts,
          (select count(*) from booking_requests b join properties p on p.id = b.property_id
             where p.owner_id = ?1 and b.status = 'requested') as open_requests,
          (select count(*) from notifications where user_id = ?1 and read_at is null) as unread,
          (select round(avg(rv.rating), 1) from reviews rv join properties p on p.id = rv.property_id
             where p.owner_id = ?1 and rv.status = 'published') as rating,
          (select count(*) from reviews rv join properties p on p.id = rv.property_id
             where p.owner_id = ?1 and rv.status = 'published') as review_count
        `,
        [user.id],
      );
      const recent = await db.query<BookingRow>(
        `select ${BOOKING_FIELDS}, coalesce(u.full_name, 'Former tenant') as tenant_name, u.phone as tenant_phone
         ${BOOKING_FROM}
         left join app_users u on u.id = b.tenant_id
         where p.owner_id = ?1
         and (b.status in ('requested','accepted') or b.id in (
           select br.id from booking_requests br join properties pr on pr.id = br.property_id
           where pr.owner_id = ?1 order by br.created_at desc, br.id limit 5
         )) order by b.created_at desc, b.id`,
        [user.id],
      );
      return { counts: counts.rows[0]!, recent: recent.rows };
    })();
    const counts = rows.counts;
    return {
      counts: {
        live: Number(counts.live),
        pending: Number(counts.pending),
        drafts: Number(counts.drafts),
        openRequests: Number(counts.open_requests),
        unread: Number(counts.unread),
        rating: counts.rating,
        reviewCount: Number(counts.review_count),
      },
      recentRequests: rows.recent.map(mapBooking),
    };
  });

  app.get('/owner/properties', async (request) => {
    const user = await requireOwner(request);
    const rows = await db.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM}
         where p.owner_id = ?1 order by p.created_at desc`,
        [user.id],
      );
    return { items: rows.rows.map(mapListing) };
  });

  app.post('/owner/properties', async (request) => {
    const user = await requireOwner(request);
    const input = parse(propertyCreateSchema, request.body);
    const propertyId = randomUUID();
    await batch([
      statement(`insert into properties (id,owner_id,title,description,address,city,area,
          gender_policy,food_policy,amenities,status,pin,h3_cell)
        values (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'draft',?11,?12)`,
      [propertyId,user.id,input.title,input.description,input.address,input.city,input.area,input.genderPolicy,
        input.foodPolicy,input.amenities,input.pin ?? null,input.pin ? latLngToCell(input.pin.lat,input.pin.lng,8) : null]),
      ...input.rooms.map(room => statement(
        `insert into room_types (property_id,name,sharing,monthly_rent,deposit,total_beds,available_beds)
         values (?1,?2,?3,?4,?5,?6,?7)`,
        [propertyId,room.name,room.sharing,room.monthlyRent,room.deposit,room.totalBeds,room.availableBeds])),
    ]);
    return { id: propertyId };
  });

  app.patch('/owner/properties/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(
      propertyInputSchema
        .extend({ amenities: propertyInputSchema.shape.amenities.removeDefault() })
        .partial(),
      request.body,
    );
    await ownProperty(id, user.id);
    const fields: string[] = [];
    const values: unknown[] = [];
    const map: Record<keyof PropertyInput, string> = {
      pin: 'pin',
      title: 'title',
      description: 'description',
      address: 'address',
      city: 'city',
      area: 'area',
      genderPolicy: 'gender_policy',
      foodPolicy: 'food_policy',
      amenities: 'amenities',
    };
    for (const [key, column] of Object.entries(map) as [keyof PropertyInput, string][]) {
      if (input[key] !== undefined) {
        values.push(input[key]);
        fields.push(`${column} = ?${values.length}`);
      }
    }
    if (input.pin !== undefined) {
      values.push(input.pin ? latLngToCell(input.pin.lat, input.pin.lng, 8) : null);
      fields.push(`h3_cell = ?${values.length}`);
    }
    if (fields.length > 0) {
    values.push(id, user.id);
    await db.query(
      `update properties set ${fields.join(', ')}
       where id = ?${values.length - 1} and owner_id = ?${values.length}`,
      values,
    );
    }
    const rows = await db.query<ListingRow>(`select ${LISTING_FIELDS} ${LISTING_FROM} where p.id = ?1 and p.owner_id = ?2`, [id,user.id]);
    if (!rows.rows[0]) throw notFound('Listing not found');
    return { listing: mapListing(rows.rows[0]) };
  });

  app.get('/owner/properties/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const detail = await (async () => {
      await ownProperty(id, user.id);
      const listing = await db.query<ListingRow>(
        `select p.pin, ${LISTING_FIELDS} ${LISTING_FROM} where p.id = ?1 and p.owner_id = ?2`,
        [id,user.id],
      );
      if (!listing.rows[0]) return null;
      const rooms = await db.query<RoomRow>(
        'select id, name, sharing, monthly_rent, deposit, total_beds, available_beds from room_types where property_id = ?1 order by sharing asc, name asc',
        [id],
      );
      const reviews = await db.query<ReviewRow>(
        `select id, rating, body, author_name, created_at from reviews
         where property_id = ?1 and status = 'published' order by created_at desc limit 20`,
        [id],
      );
      const owner = await db.query<OwnerProfileRow>(
        'select * from owner_profiles where user_id = ?1',
        [user.id],
      );
      return { ...mapDetail(listing.rows[0], rooms.rows, reviews.rows, owner.rows[0] ?? null), pin: listing.rows[0].pin };
    })();
    if (!detail) throw notFound('Listing not found');
    return { listing: detail };
  });

  app.post('/owner/properties/:id/photos/order', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(photoOrderSchema, request.body);
    await ownProperty(id, user.id);
    const existing = await db.query<{ id: string }>(
      'select id from property_photos where property_id = ?1',
      [id],
    );
    const owned = new Set(existing.rows.map((row) => row.id));
    if (
      input.photoIds.length !== existing.rows.length ||
      new Set(input.photoIds).size !== input.photoIds.length ||
      input.photoIds.some((photoId) => !owned.has(photoId))
    ) {
      throw badRequest('Photo order must list every photo on this listing once');
    }
    const updated = await db.query(`update property_photos set
        sort_order = (select key from json_each(?1) where value = property_photos.id),
        is_cover = (id = json_extract(?1,'$[0]'))
      where property_id = ?2 and exists (select 1 from properties where id = ?2 and owner_id = ?3)
        and (select count(*) from property_photos where property_id = ?2) = json_array_length(?1)
        and not exists (select id from property_photos where property_id = ?2 and id not in (select value from json_each(?1)))`,
    [input.photoIds,id,user.id]);
    if (updated.rowCount !== input.photoIds.length) throw conflict('The photos changed. Refresh the listing.');
    return { ok: true };
  });

  app.post('/owner/properties/:id/submit', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await ownProperty(id, user.id);
    const rooms = await db.query('select 1 from room_types where property_id = ?1 limit 1',[id]);
    if (!rooms.rowCount) throw badRequest('Add at least one room type before submitting');
    await batch([
      statement(`update properties set status = 'pending', submitted_at = coalesce(submitted_at,${now}), moderation_note = null
        where id = ?1 and owner_id = ?2 and status in ('draft','pending','rejected')
          and exists (select 1 from room_types where property_id = ?1)`,[id,user.id]),
      guard('changes() = 1'),
      statement("insert into moderation_events(entity_type,entity_id,actor_id,action) values ('property',?1,?2,'submit')",[id,user.id]),
    ]);
    return { ok: true, status: 'pending' };
  });

  app.post('/owner/properties/:id/archive', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await ownProperty(id, user.id);
    await batch([
      statement(`update properties set status = 'archived', archived_at = ${now}, published_at = null
        where id = ?1 and owner_id = ?2 and status <> 'archived'`,[id,user.id]),
      statement(`insert into moderation_events(entity_type,entity_id,actor_id,action)
        select 'property',?1,?2,'archive' where changes() = 1`,[id,user.id]),
    ]);
    return { ok: true, status: 'archived' };
  });

  app.post('/owner/properties/:id/photos', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };

    await ownProperty(id, user.id);

    const file = await request.file({ limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } });
    if (!file) throw badRequest('Choose a photo to upload');
    const type = ALLOWED_TYPES[file.mimetype];
    if (!type) throw badRequest('Upload a JPEG, PNG or WebP photo');

    const buffer = await file.toBuffer();
    if (buffer.length === 0) throw badRequest('That file is empty');
    if (buffer.length > MAX_PHOTO_BYTES) throw badRequest('Photos must be 5 MB or smaller');
    if (!type.signature(buffer)) {
      throw badRequest('That file does not look like a real photo');
    }

    let clean: Uint8Array;
    try {
      clean = await services.photoNormalizer.normalize(buffer, file.mimetype);
    } catch {
      throw badRequest('Use a readable JPEG, PNG or WebP photo up to 25 megapixels.');
    }
    const fileName = id.toLowerCase() + '/' + randomUUID() + '.jpg';
    await services.photos.put(fileName, clean);
    try {
      const [photo] = await db.adminQuery<{ id: string }>(
        `insert into property_photos(property_id,storage_path,alt_text,is_cover,sort_order)
         select ?1,?2,'Room photo',count(*) = 0,coalesce(max(sort_order),-1)+1 from property_photos
         where property_id = ?1 having count(*) < 12 and exists
           (select 1 from properties where id = ?1 and owner_id = ?3) returning id`,[id,fileName,user.id]);
      if (!photo) throw badRequest('Keep up to 12 photos per listing.');
      const photoId = photo.id;
      return { ok: true, photoId, url: '/files/' + fileName };
    } catch (error) {
      await services.photos.delete(fileName).catch(() => undefined);
      throw error;
    }
  });

  app.delete('/owner/photos/:photoId', async (request) => {
    const user = await requireOwner(request);
    const { photoId } = request.params as { photoId: string };
    const [photo] = await db.adminQuery<{ property_id: string; storage_path: string }>(
      `select x.property_id,x.storage_path from property_photos x join properties p on p.id = x.property_id
       where x.id = ?1 and p.owner_id = ?2`, [photoId,user.id]);
    if (!photo) throw notFound('Photo not found');
    await batch([
      statement(`delete from property_photos where id = ?1 and property_id in
        (select id from properties where owner_id = ?2)`,[photoId,user.id]),
      guard('changes() = 1'),
      statement(`update property_photos set is_cover = true where id = (
        select id from property_photos where property_id = ?1 order by sort_order,created_at,id limit 1)
        and not exists (select 1 from property_photos where property_id = ?1 and is_cover)`,[photo.property_id]),
    ]);
    const storagePath = photo.storage_path;
    if (!storagePath) throw notFound('Photo not found');
    await services.photos.delete(storagePath).catch(() => undefined);
    return { ok: true };
  });

  app.post('/owner/properties/:id/rooms', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const room = parse(roomTypeInputSchema, request.body);
    const created = await (async () => {
      await ownProperty(id, user.id);
      return db.query<{ id: string }>(
        `insert into room_types (property_id, name, sharing, monthly_rent, deposit, total_beds, available_beds)
         select ?1,?2,?3,?4,?5,?6,?7 where exists (select 1 from properties where id = ?1 and owner_id = ?8) returning id`,
        [
          id,
          room.name,
          room.sharing,
          room.monthlyRent,
          room.deposit,
          room.totalBeds,
          room.availableBeds,
          user.id,
        ],
      );
    })();
    if (!created.rowCount) throw notFound('Listing not found');
    return { id: created.rows[0]!.id };
  });

  app.patch('/owner/rooms/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const room = parse(roomTypeInputSchema, request.body);
    const updated = await db.query(
      `update room_types set name = ?2, sharing = ?3, monthly_rent = ?4, deposit = ?5,
         total_beds = ?6, available_beds = ?8
       where id = ?1
         and property_id in (select id from properties where owner_id = ?7)`,
      [
        id,
        room.name,
        room.sharing,
        room.monthlyRent,
        room.deposit,
        room.totalBeds,
        user.id,
        room.availableBeds,
      ],
    );
    if ((updated.rowCount ?? 0) === 0) throw notFound('Room not found on your listings');
    return { ok: true };
  });

  app.post('/owner/rooms/:id/availability', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(availabilitySchema, request.body);
    const changed = await db.query(`update room_types set available_beds = ?2, monthly_rent = coalesce(?3,monthly_rent)
      where id = ?1 and property_id in (select id from properties where owner_id = ?4)`,
    [id,input.availableBeds,input.monthlyRent ?? null,user.id]);
    if (!changed.rowCount) throw notFound('Room not found');
    return { ok: true };
  });

  app.delete('/owner/rooms/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const deleted = await db.query(
      `delete from room_types where id = ?1
         and property_id in (select id from properties where owner_id = ?2)`,
      [id, user.id],
    );
    if ((deleted.rowCount ?? 0) === 0) throw notFound('Room not found');
    return { ok: true };
  });

  app.get('/owner/bookings', async (request) => {
    const user = await requireOwner(request);
    const rows = await db.query<BookingRow>(
        `select ${BOOKING_FIELDS}, coalesce(u.full_name, 'Former tenant') as tenant_name, u.phone as tenant_phone
         ${BOOKING_FROM}
         left join app_users u on u.id = b.tenant_id
         where p.owner_id = ?1 order by b.created_at desc`,
        [user.id],
      );
    return { items: rows.rows.map(mapBooking) };
  });

  app.post('/owner/bookings/:id/decision', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(bookingDecisionSchema, request.body);
    await decideBooking(id,user.id,input.action === 'accept' ? 'accepted' : 'declined',input.note ?? undefined);
    return { ok: true, status: input.action === 'accept' ? 'accepted' : 'declined' };
  });

  app.post('/owner/bookings/:id/complete', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await decideBooking(id,user.id,'completed');
    return { ok: true, status: 'completed' };
  });

  app.get('/owner/reviews', async (request) => {
    const user = await requireOwner(request);
    const rows = await db.query<ReviewRow & { property_title: string }>(
        `select rv.id, rv.rating, rv.body, rv.author_name, rv.created_at, p.title as property_title
         from reviews rv join properties p on p.id = rv.property_id
         where p.owner_id = ?1 and rv.status = 'published'
         order by rv.created_at desc limit 50`,
        [user.id],
      );
    return {
      items: rows.rows.map((row) => ({ ...mapReview(row), propertyTitle: row.property_title })),
    };
  });
}
