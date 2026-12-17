import type { FastifyInstance } from 'fastify';
import { bookingCreateSchema, reviewCreateSchema, type Paginated } from '@findnearpg/shared';
import { requireUser } from '../auth.js';
import { withUser } from '../db.js';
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
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<ListingRow & { saved_at: Date }>(
        `select ${LISTING_FIELDS}, s.created_at as saved_at
         ${LISTING_FROM}
         join shortlists s on s.property_id = p.id and s.tenant_id = $1
         where p.status = 'approved' and p.archived_at is null
         order by s.created_at desc`,
        [user.id],
      ),
    );
    return {
      items: rows.rows.map((row) => ({ ...mapListing(row), savedAt: iso(row.saved_at) })),
    };
  });

  app.post('/me/shortlist', async (request) => {
    const user = await requireUser(request);
    const { propertyId } = (request.body ?? {}) as { propertyId?: string };
    if (!propertyId) throw notFound('Pick a listing to save');
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query(
        `insert into shortlists (tenant_id, property_id)
         select $1, p.id from properties p
         where p.id = $2 and p.status = 'approved' and p.archived_at is null
         on conflict (tenant_id, property_id) do nothing`,
        [user.id, propertyId],
      );
    });
    const saved = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query('select 1 from shortlists where tenant_id = $1 and property_id = $2', [
        user.id,
        propertyId,
      ]),
    );
    if (saved.rows.length === 0) throw notFound('This listing is not available to save');
    return { ok: true, saved: true };
  });

  app.delete('/me/shortlist/:propertyId', async (request) => {
    const user = await requireUser(request);
    const { propertyId } = request.params as { propertyId: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('delete from shortlists where tenant_id = $1 and property_id = $2', [
        user.id,
        propertyId,
      ]);
    });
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
    const bookingId = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const created = await client.query<{ id: string }>(
        `select (fn_create_booking($1, $2, $3, $4, $5)).id`,
        [
          input.propertyId,
          input.roomTypeId,
          input.termsAccepted,
          input.message ?? null,
          input.visitAt ?? null,
        ],
      );
      return created.rows[0]!.id;
    });
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<BookingRow>(`select ${BOOKING_FIELDS} ${BOOKING_FROM} where b.id = $1`, [bookingId]),
    );
    return { booking: mapBooking(rows.rows[0]!) };
  });

  app.get('/me/bookings', async (request) => {
    const user = await requireUser(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<BookingRow>('select * from fn_my_bookings()'),
    );
    return { items: rows.rows.map(mapBooking) } satisfies { items: ReturnType<typeof mapBooking>[] };
  });

  app.post('/bookings/:id/reschedule', async (request) => {
    const user = await requireUser(request);
    if (user.role !== 'tenant') throw forbidden('Renter accounts only');
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const { visitAt, termsAccepted } = parse(z.strictObject({
      visitAt: z.iso.date(), termsAccepted: z.literal(true),
    }), request.body);
    if (visitAt < new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)) {
      throw badRequest('Choose a visit date today or later.');
    }
    // Cancellation locks the original request and verifies its tenant. A failed
    // replacement rolls back both the bed release and the owner notification.
    return withUser({ userId: user.id, role: user.role }, async client => {
      const original = await client.query<{
        property_id: string; room_type_id: string; message: string | null; same_day: boolean; rent_at_submission: number;
      }>(`select property_id, room_type_id, message, visit_at = $2::date as same_day, rent_at_submission
          from fn_cancel_booking($1)`, [id, visitAt]);
      const previous = original.rows[0]!;
      if (previous.same_day) throw badRequest('Choose a different visit date.');
      const replacement = await client.query<{ id: string; rent_at_submission: number }>(
        'select id, rent_at_submission from fn_create_booking($1, $2, $3, $4, $5)',
        [previous.property_id, previous.room_type_id, termsAccepted, previous.message, visitAt],
      );
      const next = replacement.rows[0]!;
      if (next.rent_at_submission !== previous.rent_at_submission) {
        throw conflict('The rent has changed. Your original visit is unchanged. Review the listing first.');
      }
      return { ok: true, bookingId: next.id };
    });
  });

  app.post('/bookings/:id/cancel', async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query('select fn_cancel_booking($1)', [id]);
    });
    return { ok: true };
  });

  app.post('/reviews', async (request) => {
    const user = await requireUser(request);
    const input = parse(reviewCreateSchema, request.body);
    const review = await withUser({ userId: user.id, role: user.role }, async (client) => {
      const created = await client.query<{ id: string }>('select (fn_create_review($1, $2, $3)).id', [
        input.bookingId,
        input.rating,
        input.body,
      ]);
      return created.rows[0]!;
    });
    return { ok: true, reviewId: review.id };
  });

  app.get('/me/reviews', async (request) => {
    const user = await requireUser(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<{
        id: string;
        rating: number;
        body: string;
        created_at: Date;
        property_title: string;
      }>(
        `select rv.id, rv.rating, rv.body, rv.created_at, p.title as property_title
         from reviews rv join properties p on p.id = rv.property_id
         where rv.tenant_id = $1 order by rv.created_at desc`,
        [user.id],
      ),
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
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) =>
      client.query<{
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
        `select id, kind, title, body, entity_type, entity_id, read_at, created_at, (count(*) filter (where read_at is null) over ())::int as unread
         from notifications where user_id = $1 order by created_at desc limit 100`,
        [user.id],
      ),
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
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query(
        'update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2',
        [id, user.id],
      );
    });
    return { ok: true };
  });

  app.post('/me/notifications/read-all', async (request) => {
    const user = await requireUser(request);
    await withUser({ userId: user.id, role: user.role }, async (client) => {
      await client.query(
        'update notifications set read_at = now() where user_id = $1 and read_at is null',
        [user.id],
      );
    });
    return { ok: true };
  });

  app.get('/me/summary', async (request) => {
    const user = await requireUser(request);
    const rows = await withUser({ userId: user.id, role: user.role }, async (client) => (
      await client.query<{ saved: string; active: string; unread: string }>(
      `select
        (select count(*)::text from shortlists where tenant_id = $1) as saved,
        (select count(*)::text from booking_requests where tenant_id = $1 and status in ('requested','accepted')) as active,
        (select count(*)::text from notifications where user_id = $1 and read_at is null) as unread
      `,
        [user.id],
      )
    ).rows);
    const row = rows[0]!;
    return {
      saved: Number(row.saved),
      activeBookings: Number(row.active),
      unreadNotifications: Number(row.unread),
    } satisfies { saved: number; activeBookings: number; unreadNotifications: number };
  });
}

export type TenantSummary = Paginated<unknown>;
