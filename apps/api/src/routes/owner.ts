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
import type { PoolClient } from 'pg';
import { withUser } from '../db.js';
import { badRequest, notFound, serviceUnavailable } from '../errors.js';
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

async function ownProperty(client: PoolClient, propertyId: string, userId: string) {
  const rows = await client.query<{ id: string; owner_id: string; status: string }>(
    'select id, owner_id, status from properties where id = $1 and owner_id = $2 for update',
    [propertyId, userId],
  );
  const property = rows.rows[0];
  if (!property) throw notFound('Listing not found on your account');
  return property;
}

export async function ownerRoutes(app: FastifyInstance, services: ApiServices) {
  app.get('/owner/profile', async (request) => {
    const user = await requireOwner(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const profile = await client.query<OwnerProfileRow>(
        'select * from owner_profiles where user_id = $1',
        [user.id],
      );
      const documents = await client.query<{
        id: string;
        doc_type: string;
        reference: string;
        created_at: Date;
      }>(
        'select id, doc_type, reference, created_at from owner_documents where owner_id = $1 order by created_at desc',
        [user.id],
      );
      return { profile: profile.rows[0] ?? null, documents: documents.rows };
    });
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
    const profile = await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('delete from owner_documents where owner_id = $1', [user.id]);
      for (const doc of input.documents) {
        await client.query(
          'insert into owner_documents (owner_id, doc_type, reference) values ($1, $2, $3)',
          [user.id, doc.docType, doc.reference],
        );
      }
      const result = await client.query<OwnerProfileRow>(
        `select * from fn_request_owner_verification($1, $2, $3, $4, $5, $6)`,
        [
          input.businessName,
          input.contactPhone,
          input.whatsapp || null,
          input.city,
          input.area,
          input.bio || null,
        ],
      );
      return result.rows[0]!;
    });
    return { profile: mapOwnerProfile(profile) };
  });

  app.get('/owner/dashboard', async (request) => {
    const user = await requireOwner(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const counts = await client.query<{
        live: string;
        pending: string;
        drafts: string;
        open_requests: string;
        unread: string;
        rating: number | null;
        review_count: string;
      }>(
        `select
          (select count(*)::text from properties where owner_id = $1 and status = 'approved') as live,
          (select count(*)::text from properties where owner_id = $1 and status = 'pending') as pending,
          (select count(*)::text from properties where owner_id = $1 and status in ('draft','rejected')) as drafts,
          (select count(*)::text from booking_requests b join properties p on p.id = b.property_id
             where p.owner_id = $1 and b.status = 'requested') as open_requests,
          (select count(*)::text from notifications where user_id = $1 and read_at is null) as unread,
          (select round(avg(rv.rating)::numeric, 1)::float from reviews rv join properties p on p.id = rv.property_id
             where p.owner_id = $1 and rv.status = 'published') as rating,
          (select count(*)::text from reviews rv join properties p on p.id = rv.property_id
             where p.owner_id = $1 and rv.status = 'published') as review_count
        `,
        [user.id],
      );
      const recent = await client.query<BookingRow>(
        `select ${BOOKING_FIELDS}, coalesce(u.full_name, 'Former tenant') as tenant_name, u.phone as tenant_phone
         ${BOOKING_FROM}
         left join app_users u on u.id = b.tenant_id
         where p.owner_id = $1
         and (b.status in ('requested','accepted') or b.id in (
           select br.id from booking_requests br join properties pr on pr.id = br.property_id
           where pr.owner_id = $1 order by br.created_at desc, br.id limit 5
         )) order by b.created_at desc, b.id`,
        [user.id],
      );
      return { counts: counts.rows[0]!, recent: recent.rows };
    });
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
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM}
         where p.owner_id = $1 order by p.created_at desc`,
        [user.id],
      ),
    );
    return { items: rows.rows.map(mapListing) };
  });

  app.post('/owner/properties', async (request) => {
    const user = await requireOwner(request);
    const input = parse(propertyCreateSchema, request.body);
    const propertyId = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const created = await client.query<{ id: string }>(
        `insert into properties (owner_id, title, description, address, city, area,
            gender_policy, food_policy, amenities, status, pin, h3_cell)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft', $10, $11)
         returning id`,
        [
          user.id,
          input.title,
          input.description,
          input.address,
          input.city,
          input.area,
          input.genderPolicy,
          input.foodPolicy,
          input.amenities,
          input.pin ?? null,
          input.pin ? latLngToCell(input.pin.lat, input.pin.lng, 8) : null,
        ],
      );
      const id = created.rows[0]!.id;
      for (const room of input.rooms) {
        await client.query(
          `insert into room_types (property_id, name, sharing, monthly_rent, deposit, total_beds, available_beds)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [
            id,
            room.name,
            room.sharing,
            room.monthlyRent,
            room.deposit,
            room.totalBeds,
            room.availableBeds,
          ],
        );
      }
      return id;
    });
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
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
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
          fields.push(`${column} = $${values.length}`);
        }
      }
      if (input.pin !== undefined) {
        values.push(input.pin ? latLngToCell(input.pin.lat, input.pin.lng, 8) : null);
        fields.push(`h3_cell = $${values.length}`);
      }
      if (fields.length === 0) return;
      values.push(id);
      await client.query(
        `update properties set ${fields.join(', ')}
         where id = $${values.length}`,
        values,
      );
    });
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<ListingRow>(`select ${LISTING_FIELDS} ${LISTING_FROM} where p.id = $1`, [id]),
    );
    if (!rows.rows[0]) throw notFound('Listing not found');
    return { listing: mapListing(rows.rows[0]) };
  });

  app.get('/owner/properties/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const detail = await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
      const listing = await client.query<ListingRow>(
        `select p.pin, ${LISTING_FIELDS} ${LISTING_FROM} where p.id = $1`,
        [id],
      );
      if (!listing.rows[0]) return null;
      const rooms = await client.query<RoomRow>(
        'select id, name, sharing, monthly_rent, deposit, total_beds, available_beds from room_types where property_id = $1 order by sharing asc, name asc',
        [id],
      );
      const reviews = await client.query<ReviewRow>(
        `select id, rating, body, author_name, created_at from reviews
         where property_id = $1 and status = 'published' order by created_at desc limit 20`,
        [id],
      );
      const owner = await client.query<OwnerProfileRow>(
        'select * from owner_profiles where user_id = $1',
        [user.id],
      );
      return { ...mapDetail(listing.rows[0], rooms.rows, reviews.rows, owner.rows[0] ?? null), pin: listing.rows[0].pin };
    });
    if (!detail) throw notFound('Listing not found');
    return { listing: detail };
  });

  app.post('/owner/properties/:id/photos/order', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(photoOrderSchema, request.body);
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
      const existing = await client.query<{ id: string }>(
        'select id from property_photos where property_id = $1',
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
      await client.query('update property_photos set is_cover = false where property_id = $1', [id]);
      for (const [index, photoId] of input.photoIds.entries()) {
        await client.query(
          'update property_photos set sort_order = $2, is_cover = $3 where id = $1 and property_id = $4',
          [photoId, index, index === 0, id],
        );
      }
    });
    return { ok: true };
  });

  app.post('/owner/properties/:id/submit', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
      await client.query('select fn_submit_property($1)', [id]);
    });
    return { ok: true, status: 'pending' };
  });

  app.post('/owner/properties/:id/archive', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
      await client.query('select fn_archive_property($1)', [id]);
    });
    return { ok: true, status: 'archived' };
  });

  app.post('/owner/properties/:id/photos', async (request) => {
    const user = await requireOwner(request);
    if (!services.photos.configured) {
      throw serviceUnavailable('Image storage is not configured yet.');
    }
    const { id } = request.params as { id: string };

    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
    });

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
      const photoId = await withUser({ userId: user.id, role: user.role }, async (client) => {
        await ownProperty(client, id, user.id);
        const {
          rows: [existing],
        } = await client.query(
          'select count(*) as n, coalesce(max(sort_order), -1) + 1 as position from property_photos where property_id = $1',
          [id],
        );
        if (Number(existing.n) >= 12) throw badRequest('Keep up to 12 photos per listing.');
        const {
          rows: [row],
        } = await client.query(
          'insert into property_photos (property_id, storage_path, alt_text, is_cover, sort_order) values ($1,$2,$3,$4,$5) returning id',
          [id, fileName, 'Room photo', Number(existing.n) === 0, existing.position],
        );
        return row.id as string;
      });
      return { ok: true, photoId, url: '/files/' + fileName };
    } catch (error) {
      await services.photos.delete(fileName).catch(() => undefined);
      throw error;
    }
  });

  app.delete('/owner/photos/:photoId', async (request) => {
    const user = await requireOwner(request);
    if (!services.photos.configured) {
      throw serviceUnavailable('Image storage is not configured yet.');
    }
    const { photoId } = request.params as { photoId: string };
    const storagePath = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const {
        rows: [photo],
      } = await client.query('select property_id from property_photos where id = $1', [photoId]);
      if (!photo) throw notFound('Photo not found');
      await ownProperty(client, photo.property_id, user.id);
      const deleted = await client.query<{ storage_path: string; is_cover: boolean }>(
        'delete from property_photos where id = $1 returning storage_path, is_cover',
        [photoId],
      );
      if (deleted.rows[0]?.is_cover) {
        await client.query(
          'update property_photos set is_cover = true where id = (select id from property_photos where property_id = $1 order by sort_order, created_at limit 1)',
          [photo.property_id],
        );
      }
      return deleted.rows[0]?.storage_path ?? null;
    });
    if (!storagePath) throw notFound('Photo not found');
    await services.photos.delete(storagePath).catch(() => undefined);
    return { ok: true };
  });

  app.post('/owner/properties/:id/rooms', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const room = parse(roomTypeInputSchema, request.body);
    const created = await withUser({ userId: user.id, role: user.role }, async (client) => {
      await ownProperty(client, id, user.id);
      return client.query<{ id: string }>(
        `insert into room_types (property_id, name, sharing, monthly_rent, deposit, total_beds, available_beds)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [
          id,
          room.name,
          room.sharing,
          room.monthlyRent,
          room.deposit,
          room.totalBeds,
          room.availableBeds,
        ],
      );
    });
    return { id: created.rows[0]!.id };
  });

  app.patch('/owner/rooms/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const room = parse(roomTypeInputSchema, request.body);
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      const updated = await client.query(
        `update room_types set name = $2, sharing = $3, monthly_rent = $4, deposit = $5,
           total_beds = $6, available_beds = $8
         where id = $1
           and property_id in (select id from properties where owner_id = $7)`,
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
    });
    return { ok: true };
  });

  app.post('/owner/rooms/:id/availability', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(availabilitySchema, request.body);
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('select fn_update_availability($1, $2, $3)', [
        id,
        input.availableBeds,
        input.monthlyRent ?? null,
      ]);
    });
    return { ok: true };
  });

  app.delete('/owner/rooms/:id', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      const booked = await client.query<{ count: string }>(
        `select count(*)::text as count from booking_requests
         where room_type_id = $1 and status in ('requested','accepted')`,
        [id],
      );
      if (Number(booked.rows[0]?.count ?? 0) > 0) {
        throw badRequest('This room has open requests. Resolve them before removing it.');
      }
      const deleted = await client.query(
        `delete from room_types where id = $1
           and property_id in (select id from properties where owner_id = $2)`,
        [id, user.id],
      );
      if ((deleted.rowCount ?? 0) === 0) throw notFound('Room not found');
    });
    return { ok: true };
  });

  app.get('/owner/bookings', async (request) => {
    const user = await requireOwner(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<BookingRow>(
        `select ${BOOKING_FIELDS}, coalesce(u.full_name, 'Former tenant') as tenant_name, u.phone as tenant_phone
         ${BOOKING_FROM}
         left join app_users u on u.id = b.tenant_id
         where p.owner_id = $1 order by b.created_at desc`,
        [user.id],
      ),
    );
    return { items: rows.rows.map(mapBooking) };
  });

  app.post('/owner/bookings/:id/decision', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    const input = parse(bookingDecisionSchema, request.body);
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('select fn_decide_booking($1, $2, $3)', [id, input.action, input.note ?? null]);
    });
    return { ok: true, status: input.action === 'accept' ? 'accepted' : 'declined' };
  });

  app.post('/owner/bookings/:id/complete', async (request) => {
    const user = await requireOwner(request);
    const { id } = request.params as { id: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('select fn_complete_booking($1)', [id]);
    });
    return { ok: true, status: 'completed' };
  });

  app.get('/owner/reviews', async (request) => {
    const user = await requireOwner(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<ReviewRow & { property_title: string }>(
        `select rv.id, rv.rating, rv.body, rv.author_name, rv.created_at, p.title as property_title
         from reviews rv join properties p on p.id = rv.property_id
         where p.owner_id = $1 and rv.status = 'published'
         order by rv.created_at desc limit 50`,
        [user.id],
      ),
    );
    return {
      items: rows.rows.map((row) => ({ ...mapReview(row), propertyTitle: row.property_title })),
    };
  });
}
