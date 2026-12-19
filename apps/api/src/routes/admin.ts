import type { FastifyInstance } from 'fastify';
import type { QueryResultRow } from 'pg';
import { z } from 'zod';
import { moderationDecisionSchema, PROPERTY_STATUSES } from '@findnearpg/shared';
import { requireAdmin } from '../auth.js';
import { withUser } from '../db.js';
import { badRequest, notFound } from '../errors.js';
import { iso, parse } from '../http.js';
import {
  LISTING_FIELDS,
  LISTING_FROM,
  mapListing,
  mapOwnerProfile,
  type ListingRow,
  type OwnerProfileRow,
} from '../sql.js';

type Cursor = { time: string | null; id: string };
type CursorRow = QueryResultRow & { cursor_time: string | null; cursor_id: string };
const PAGE_SIZE = 100;

function decodeCursor(value: unknown): Cursor | null {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 512) throw badRequest('Invalid page cursor');
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<Cursor>;
    if (
      typeof parsed.id !== 'string' || !/^[a-f\d-]{36}$/i.test(parsed.id) ||
      (parsed.time !== null && (typeof parsed.time !== 'string' || !Number.isFinite(Date.parse(parsed.time))))
    ) throw new Error();
    return { id: parsed.id, time: parsed.time ?? null };
  } catch {
    throw badRequest('Invalid page cursor');
  }
}

function nextCursor<T extends CursorRow>(rows: T[]): string | null {
  if (rows.length <= PAGE_SIZE) return null;
  const row = rows[PAGE_SIZE - 1]!;
  return Buffer.from(JSON.stringify({ time: row.cursor_time, id: row.cursor_id })).toString('base64url');
}

const adminAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('hide'), reason: z.enum(['privacy concern', 'spam or abuse']) }),
  z.strictObject({ action: z.literal('restore'), reason: z.literal('moderation reviewed') }),
  z.strictObject({ action: z.literal('revoke'), reason: z.enum(['account request', 'security concern']) }),
]);

export async function adminRoutes(app: FastifyInstance) {
  app.get('/admin/activity', async (request, reply) => {
    const admin = await requireAdmin(request);
    reply.header('cache-control', 'private, no-store');
    const query = parse(z.strictObject({
      kind: z.enum(['reviews', 'sessions']), cursor: z.string().max(512).optional(),
    }), request.query);
    const cursor = decodeCursor(query.cursor);
    if (cursor && !cursor.time) throw badRequest('Invalid page cursor');
    const values = [cursor?.time ?? null, cursor?.id ?? null, PAGE_SIZE + 1];
    return withUser({ userId: admin.id, role: admin.role }, async (client) => {
      if (query.kind === 'reviews') {
        const { rows } = await client.query<CursorRow & {
          title: string; body: string; rating: number; status: 'published' | 'hidden';
        }>(`select rv.id as cursor_id, rv.rating, rv.body, rv.status, p.title,
            to_char(rv.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time
           from reviews rv join properties p on p.id = rv.property_id
           where ($1::timestamptz is null or (rv.created_at, rv.id) < ($1::timestamptz, $2::uuid))
           order by rv.created_at desc, rv.id desc limit $3`, values);
        return { items: rows.slice(0, PAGE_SIZE).map(row => ({
          kind: 'review', id: row.cursor_id, createdAt: row.cursor_time, title: row.title,
          status: row.status, rating: row.rating, body: row.body,
        })), nextCursor: nextCursor(rows) };
      }
      const { rows } = await client.query<CursorRow & { full_name: string; role: 'tenant' | 'owner' }>(
        `select s.id as cursor_id, s.full_name, s.role,
            to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time
           from fn_admin_sessions($1, $2) s
           order by s.created_at desc, s.id desc limit $3`, values);
      return { items: rows.slice(0, PAGE_SIZE).map(row => ({
        kind: 'session', id: row.cursor_id, createdAt: row.cursor_time, fullName: row.full_name, role: row.role,
      })), nextCursor: nextCursor(rows) };
    });
  });

  app.post('/admin/activity/:id', async (request, reply) => {
    const admin = await requireAdmin(request);
    reply.header('cache-control', 'private, no-store');
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const { action, reason } = parse(adminAction, request.body);
    await withUser({ userId: admin.id, role: admin.role }, client =>
      client.query('select fn_admin_action($1, $2, $3)', [id, action, reason]));
    return { ok: true };
  });

  app.get('/admin/queue', async (request) => {
    const admin = await requireAdmin(request);
    const query = request.query as { ownerCursor?: unknown; propertyCursor?: unknown };
    const ownerCursor = decodeCursor(query.ownerCursor);
    const propertyCursor = decodeCursor(query.propertyCursor);
    const result = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      const ownerRows = await client.query<OwnerProfileRow & { email: string; full_name: string; cursor_time: string | null; cursor_id: string }>(
        `select op.*, fn_visible_user_email(u.id) as email, u.full_name,
                to_char(op.submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time,
                op.user_id as cursor_id
         from owner_profiles op join app_users u on u.id = op.user_id
         where op.verification_status = 'pending' and (
           $1::uuid is null or
           ($3::boolean and op.submitted_at is null and op.user_id > $1::uuid) or
           (not $3::boolean and (op.submitted_at is null or
             (op.submitted_at, op.user_id) > ($2::timestamptz, $1::uuid)))
         )
         order by op.submitted_at asc nulls last, op.user_id asc limit $4`,
        [ownerCursor?.id ?? null, ownerCursor?.time ?? null, ownerCursor?.time === null, PAGE_SIZE + 1],
      );
      const propertyRows = await client.query<ListingRow & { owner_name: string; cursor_time: string | null; cursor_id: string }>(
        `select ${LISTING_FIELDS}, p.pin, u.full_name as owner_name,
                to_char(p.submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time,
                p.id as cursor_id
         ${LISTING_FROM}
         join app_users u on u.id = p.owner_id
         where p.status = 'pending' and (
           $1::uuid is null or
           ($3::boolean and p.submitted_at is null and p.id > $1::uuid) or
           (not $3::boolean and (p.submitted_at is null or
             (p.submitted_at, p.id) > ($2::timestamptz, $1::uuid)))
         )
         order by p.submitted_at asc nulls last, p.id asc limit $4`,
        [propertyCursor?.id ?? null, propertyCursor?.time ?? null, propertyCursor?.time === null, PAGE_SIZE + 1],
      );
      const owners = ownerRows.rows.slice(0, PAGE_SIZE);
      const properties = propertyRows.rows.slice(0, PAGE_SIZE);
      const documents = await client.query<{
        owner_id: string;
        id: string;
        doc_type: string;
        reference: string;
        created_at: Date;
      }>(
        `select d.owner_id, d.id, d.doc_type, d.reference, d.created_at
         from owner_documents d
         join owner_profiles op on op.user_id = d.owner_id
         where op.user_id = any($1::uuid[])
         order by d.created_at desc`,
        [owners.map((owner) => owner.user_id)],
      );
      const events = await client.query<{
        id: string;
        entity_type: string;
        entity_id: string;
        action: string;
        reason: string | null;
        created_at: Date;
        actor_name: string | null;
      }>(
        `select me.id, me.entity_type, me.entity_id, me.action, me.reason, me.created_at,
                u.full_name as actor_name
         from moderation_events me left join app_users u on u.id = me.actor_id
         order by me.created_at desc limit 40`,
      );
      return {
        owners,
        ownersNextCursor: nextCursor(ownerRows.rows),
        properties,
        propertiesNextCursor: nextCursor(propertyRows.rows),
        events: events.rows,
        documents: documents.rows,
      };
    });

    return {
      owners: result.owners.map((owner) => ({
        ...mapOwnerProfile(owner),
        email: owner.email,
        fullName: owner.full_name,
        documents: result.documents
          .filter((doc) => doc.owner_id === owner.user_id)
          .map((doc) => ({
            id: doc.id,
            docType: doc.doc_type,
            reference: doc.reference,
            createdAt: iso(doc.created_at),
          })),
      })),
      properties: result.properties.map((row) => ({
        ...mapListing(row),
        pin: row.pin,
        ownerName: row.owner_name,
      })),
      ownersNextCursor: result.ownersNextCursor,
      propertiesNextCursor: result.propertiesNextCursor,
      events: result.events.map((event) => ({
        id: event.id,
        entityType: event.entity_type,
        entityId: event.entity_id,
        action: event.action,
        reason: event.reason,
        actor: event.actor_name ?? 'System',
        createdAt: iso(event.created_at),
      })),
    };
  });

  app.get('/admin/listings', async (request) => {
    const admin = await requireAdmin(request);
    const query = parse(z.strictObject({
      status: z.enum(PROPERTY_STATUSES).optional(),
      cursor: z.string().max(512).optional(),
    }), request.query);
    const { status, cursor: rawCursor } = query;
    const cursor = decodeCursor(rawCursor);
    const rows = await withUser({ userId: admin.id, role: admin.role }, async (client) =>
      client.query<ListingRow & CursorRow>(
        `select ${LISTING_FIELDS},
           to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time,
           p.id as cursor_id ${LISTING_FROM}
         where ($1::text is null or p.status = $1) and
           ($2::uuid is null or (p.created_at, p.id) < ($3::timestamptz, $2::uuid))
         order by p.created_at desc, p.id desc limit $4`,
        [status ?? null, cursor?.id ?? null, cursor?.time ?? null, PAGE_SIZE + 1],
      ),
    );
    return { items: rows.rows.slice(0, PAGE_SIZE).map(mapListing), nextCursor: nextCursor(rows.rows) };
  });

  app.post('/admin/listings/:id/restore', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const listing = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      await client.query('select fn_restore_archived_property($1)', [id]);
      const result = await client.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM} where p.id = $1`, [id],
      );
      return result.rows[0];
    });
    if (!listing) throw notFound('Listing not found');
    return { listing: mapListing(listing) };
  });

  app.post('/admin/owners/:id/decision', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const input = parse(moderationDecisionSchema, request.body);
    if (input.action === 'archive') throw badRequest('Owners are approved or rejected');
    const profile = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      const result = await client.query<OwnerProfileRow>('select * from fn_moderate_owner($1, $2, $3)', [
        id,
        input.action,
        input.reason ?? null,
      ]);
      return result.rows[0];
    });
    if (!profile) throw notFound('Owner not found');
    return { profile: mapOwnerProfile(profile) };
  });

  app.post('/admin/listings/:id/decision', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const input = parse(moderationDecisionSchema, request.body);
    const listing = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      const result = await client.query<ListingRow>('select * from fn_moderate_property($1, $2, $3)', [
        id,
        input.action,
        input.reason ?? null,
      ]);
      return result.rows[0];
    });
    if (!listing) throw notFound('Listing not found');
    return { listing: mapListing(listing) };
  });

  app.get('/admin/stats', async (request) => {
    const admin = await requireAdmin(request);
    const rows = await withUser({ userId: admin.id, role: admin.role }, async (client) => (
      await client.query<{
      tenants: string;
      owners: string;
      pending_owners: string;
      listings: string;
      pending_listings: string;
      inventory: { drafts: number; returned: number; missingRooms: number; searchable: number; available: number };
      bookings: string;
      support_open: string;
      }>(
      `select
        (select count(*)::text from app_users where role = 'tenant') as tenants,
        (select count(*)::text from app_users where role = 'owner') as owners,
        (select count(*)::text from owner_profiles where verification_status = 'pending') as pending_owners,
        (select count(*)::text from properties where status = 'approved' and archived_at is null) as listings,
        (select json_build_object(
           'drafts', count(*) filter (where p.status = 'draft'),
           'returned', count(*) filter (where p.status = 'rejected'),
           'missingRooms', count(*) filter (where p.status = 'approved' and r.property_id is null),
           'searchable', count(*) filter (where p.status = 'approved' and r.property_id is not null),
           'available', count(*) filter (where p.status = 'approved' and r.open)
         ) from properties p left join (
           select property_id, bool_or(available_beds > 0) as open from room_types group by property_id
         ) r on r.property_id = p.id
         where p.archived_at is null and not p.is_demo) as inventory,
        (select count(*)::text from properties where status = 'pending') as pending_listings,
        (select count(*)::text from booking_requests) as bookings,
        (select count(*)::text from support_requests where status = 'open') as support_open`,
      )
    ).rows);
    const row = rows[0]!;
    return {
      tenants: Number(row.tenants),
      owners: Number(row.owners),
      pendingOwners: Number(row.pending_owners),
      inventory: row.inventory,
      liveListings: Number(row.listings),
      pendingListings: Number(row.pending_listings),
      bookings: Number(row.bookings),
      openSupport: Number(row.support_open),
    } satisfies Record<string, number | typeof row.inventory>;
  });

  app.get('/admin/support', async (request) => {
    const admin = await requireAdmin(request);
    const { cursor: rawCursor, status } = request.query as { cursor?: unknown; status?: string };
    if (status && !['all', 'open', 'closed'].includes(status)) throw badRequest('Invalid support status filter');
    const statusFilter = status === 'all' ? null : status ?? null;
    const cursor = decodeCursor(rawCursor);
    const rows = await withUser({ userId: admin.id, role: admin.role }, async (client) => (
      await client.query<{
      id: string;
      email: string;
      category: string;
      message: string;
      status: string;
      created_at: Date;
      cursor_time: string | null;
      cursor_id: string;
      }>(
        `select id, email, category, message, status, created_at,
                to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_time,
                id as cursor_id
         from support_requests
         where ($1::text is null or status = $1) and
           ($2::uuid is null or (created_at, id) < ($3::timestamptz, $2::uuid))
         order by created_at desc, id desc limit $4`,
        [statusFilter, cursor?.id ?? null, cursor?.time ?? null, PAGE_SIZE + 1],
      )
    ).rows);
    return {
      items: rows.slice(0, PAGE_SIZE).map((row) => ({
        id: row.id,
        email: row.email,
        category: row.category,
        message: row.message,
        status: row.status,
        createdAt: iso(row.created_at),
      })),
      nextCursor: nextCursor(rows),
    };
  });

  app.patch('/admin/support/:id', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const { status } = (request.body ?? {}) as { status?: string };
    if (status !== 'open' && status !== 'closed') throw badRequest('Status must be open or closed');
    const changed = await withUser({ userId: admin.id, role: admin.role }, async (client) =>
      client.query('update support_requests set status = $2 where id = $1 returning id', [id, status]),
    );
    if (!changed.rowCount) throw notFound('Support request not found');
    return { ok: true };
  });
}
