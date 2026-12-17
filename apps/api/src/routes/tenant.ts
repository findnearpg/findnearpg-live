import type { FastifyInstance } from 'fastify';
import { bookingCreateSchema, reviewCreateSchema, type Paginated } from '@findnearpg/shared';
import { requireUser } from '../auth.js';
import { randomUUID } from 'node:crypto';
import { batch, guard, statement } from '../db.js';
import * as db from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { z } from 'zod';
import { iso, parse } from '../http.js';
import {
  BOOKING_FIELDS,
  BOOKING_FROM,
  LISTING_FIELDS,
  LISTING_FROM,
  mapBooking,
  mapListing,
  type BookingRow,
  type ListingRow,
} from '../sql.js';

export async function tenantRoutes(app: FastifyInstance) {
  // Notifications and their badge are shared with the owner workspace.
  app.addHook('onRequest', async (request) => {
    if (request.portal && request.portal !== 'tenant' &&
        !/^\/api\/me\/(?:summary|notifications(?:\/|$))/.test(request.routeOptions.url ?? '')) {
      throw forbidden('Renter accounts only');
    }
  });
  app.get('/me/shortlist', async (request) => {
    const user = await requireUser(request);
    const rows = await db.query<ListingRow & { saved_at: Date }>(
        `select ${LISTING_FIELDS}, s.created_at as saved_at
         ${LISTING_FROM}
         join shortlists s on s.property_id = p.id and s.tenant_id = ?1
         where p.status = 'approved' and p.archived_at is null
         order by s.created_at desc`,
        [user.id],
      );
    return {
      items: rows.rows.map((row) => ({ ...mapListing(row), savedAt: iso(row.saved_at) })),
    };
  });

  app.post('/me/shortlist', async (request) => {
    const user = await requireUser(request);
    const { propertyId } = (request.body ?? {}) as { propertyId?: string };
    if (!propertyId) throw notFound('Pick a listing to save');
    await db.query(
      `insert into shortlists (tenant_id, property_id)
       select ?1, p.id from properties p
       where p.id = ?2 and p.status = 'approved' and p.archived_at is null
       on conflict (tenant_id, property_id) do nothing`,
      [user.id, propertyId],
    );
    const saved = await db.query('select 1 from shortlists where tenant_id = ?1 and property_id = ?2', [
        user.id,
        propertyId,
      ]);
    if (saved.rows.length === 0) throw notFound('This listing is not available to save');
    return { ok: true, saved: true };
  });

  app.delete('/me/shortlist/:propertyId', async (request) => {
    const user = await requireUser(request);
    const { propertyId } = request.params as { propertyId: string };
    await db.query('delete from shortlists where tenant_id = ?1 and property_id = ?2', [
      user.id,
      propertyId,
    ]);
    return { ok: true, saved: false };
  });

  app.post('/bookings', async (request) => {
    const user = await requireUser(request);
    const input = parse(bookingCreateSchema, request.body);
    if (
      input.visitAt &&
      input.visitAt < new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)
    ) {
      throw badRequest('Choose a visit date today or later.');
    }
    if (user.role !== 'tenant') throw forbidden('Renter accounts only');
    const bookingId = randomUUID();
    await db.query(`insert into booking_requests(id,tenant_id,property_id,room_type_id,rent_at_submission,
        visit_at,message,terms_accepted_at)
      values (?1,?2,?3,?4,(select monthly_rent from room_types where id = ?4),?5,nullif(trim(?6),''),
        strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
    [bookingId,user.id,input.propertyId,input.roomTypeId,input.visitAt ?? null,input.message ?? null]);
    const rows = await db.query<BookingRow>(`select ${BOOKING_FIELDS} ${BOOKING_FROM}
      where b.id = ?1 and b.tenant_id = ?2`, [bookingId,user.id]);
    return { booking: mapBooking(rows.rows[0]!) };
  });

  app.get('/me/bookings', async (request) => {
    const user = await requireUser(request);
    const rows = await db.query<BookingRow>(`select ${BOOKING_FIELDS}, (p.status = 'approved' and p.archived_at is null) as is_live
        ${BOOKING_FROM} where b.tenant_id = ?1 order by b.created_at desc, b.rowid desc`, [user.id]);
    return { items: rows.rows.map(mapBooking) } satisfies { items: ReturnType<typeof mapBooking>[] };
  });

  app.post('/bookings/:id/reschedule', async (request) => {
    const user = await requireUser(request);
    if (user.role !== 'tenant') throw forbidden('Renter accounts only');
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const { visitAt } = parse(z.strictObject({
      visitAt: z.iso.date(), termsAccepted: z.literal(true),
    }), request.body);
    if (visitAt < new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)) {
      throw badRequest('Choose a visit date today or later.');
    }
    const previous = await db.query<{ visit_at: string | null }>(
      'select visit_at from booking_requests where id = ?1 and tenant_id = ?2', [id,user.id]);
    if (!previous.rowCount) throw forbidden('Not your request');
    if (previous.rows[0]?.visit_at === visitAt) throw badRequest('Choose a different visit date.');
    const bookingId = randomUUID();
    // A failed replacement (including a price change) rolls back the bed release.
    await batch([
      statement(`update booking_requests set status = 'cancelled' where id = ?1 and tenant_id = ?2
        and status in ('requested','accepted')`, [id,user.id]),
      guard('changes() = 1'),
      statement(`insert into booking_requests(id,tenant_id,property_id,room_type_id,rent_at_submission,
          visit_at,message,terms_accepted_at)
        select ?1,tenant_id,property_id,room_type_id,rent_at_submission,?2,message,strftime('%Y-%m-%dT%H:%M:%fZ','now')
        from booking_requests where id = ?3 and tenant_id = ?4`, [bookingId,visitAt,id,user.id]),
    ]);
    return { ok: true, bookingId };
  });

  app.post('/bookings/:id/cancel', async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const changed = await db.query(`update booking_requests set status = 'cancelled'
      where id = ?1 and tenant_id = ?2 and status in ('requested','accepted')`, [id,user.id]);
    if (!changed.rowCount) {
      const own = await db.query('select 1 from booking_requests where id = ?1 and tenant_id = ?2', [id,user.id]);
      if (!own.rowCount) throw forbidden('Not your request');
      throw conflict('This request has already changed');
    }
    return { ok: true };
  });

  app.post('/reviews', async (request) => {
    const user = await requireUser(request);
    const input = parse(reviewCreateSchema, request.body);
    if (user.role !== 'tenant') throw forbidden('Renter accounts only');
    const reviewId = randomUUID();
    const review = await db.query(`insert into reviews(id,booking_id,tenant_id,property_id,rating,body,author_name)
      select ?1,b.id,b.tenant_id,b.property_id,?2,?3,?4 from booking_requests b
      where b.id = ?5 and b.tenant_id = ?6`,
    [reviewId,input.rating,input.body ?? '',user.fullName.split(' ')[0]!.slice(0,40),input.bookingId,user.id]);
    if (!review.rowCount) throw forbidden('Not your visit');
    return { ok: true, reviewId };
  });

  app.get('/me/reviews', async (request) => {
    const user = await requireUser(request);
    const rows = await db.query<{
        id: string;
        rating: number;
        body: string;
        created_at: Date;
        property_title: string;
      }>(
        `select rv.id, rv.rating, rv.body, rv.created_at, p.title as property_title
         from reviews rv join properties p on p.id = rv.property_id
         where rv.tenant_id = ?1 order by rv.created_at desc`,
        [user.id],
      );
    return {
      items: rows.rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        body: row.body,
        propertyTitle: row.property_title,
        createdAt: iso(row.created_at),
      })),
    };
  });

  app.get('/me/notifications', async (request) => {
    const user = await requireUser(request);
    const rows = await db.query<{
        id: string;
        kind: string;
        title: string;
        body: string;
        entity_type: string | null;
        entity_id: string | null;
        unread: number;
        read_at: Date | null;
        created_at: Date;
      }>(
        `select id, kind, title, body, entity_type, entity_id, read_at, created_at, (count(*) filter (where read_at is null) over ()) as unread
         from notifications where user_id = ?1 order by created_at desc limit 100`,
        [user.id],
      );
    return {
      items: rows.rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        body: row.body,
        entityType: row.entity_type,
        entityId: row.entity_id,
        readAt: iso(row.read_at),
        createdAt: iso(row.created_at) ?? new Date().toISOString(),
      })),
      unread: rows.rows[0]?.unread ?? 0,
    } satisfies { items: unknown[]; unread: number };
  });

  app.post('/me/notifications/:id/read', async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    await db.query(
      `update notifications set read_at = coalesce(read_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) where id = ?1 and user_id = ?2`,
      [id, user.id],
    );
    return { ok: true };
  });

  app.post('/me/notifications/read-all', async (request) => {
    const user = await requireUser(request);
    await db.query(
      `update notifications set read_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') where user_id = ?1 and read_at is null`,
      [user.id],
    );
    return { ok: true };
  });

  app.get('/me/summary', async (request) => {
    const user = await requireUser(request);
    const rows = await (
      await db.query<{ saved: string; active: string; unread: string }>(
      `select
        (select count(*) from shortlists where tenant_id = ?1) as saved,
        (select count(*) from booking_requests where tenant_id = ?1 and status in ('requested','accepted')) as active,
        (select count(*) from notifications where user_id = ?1 and read_at is null) as unread
      `,
        [user.id],
      )
    ).rows;
    const row = rows[0]!;
    return {
      saved: Number(row.saved),
      activeBookings: Number(row.active),
      unreadNotifications: Number(row.unread),
    } satisfies { saved: number; activeBookings: number; unreadNotifications: number };
  });
}

export type TenantSummary = Paginated<unknown>;
