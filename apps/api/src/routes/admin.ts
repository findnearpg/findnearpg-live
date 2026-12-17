import type { FastifyInstance } from 'fastify';
import { batch, guard, statement } from '../db.js';
import { z } from 'zod';
import { moderationDecisionSchema } from '@findnearpg/shared';
import { requireAdmin } from '../auth.js';
import * as db from '../db.js';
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
type CursorRow = { cursor_time: string | null; cursor_id: string };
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

const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

function audit(adminId: string, kind: string, target: string, action: string, reason?: string | null) {
  return [
    guard('changes() = 1'),
    guard("exists (select 1 from app_users where id = ?1 and role = 'admin')", [adminId]),
    statement(`insert into moderation_events (entity_type,entity_id,actor_id,action,reason)
      values (?1,?2,?3,?4,?5)`, [kind,target,adminId,action,reason ?? null]),
  ];
}

export async function adminRoutes(app: FastifyInstance) {
  app.get('/admin/activity', async (request, reply) => {
    await requireAdmin(request);
    reply.header('cache-control', 'private, no-store');
    const query = parse(z.strictObject({
      kind: z.enum(['reviews', 'sessions']), cursor: z.string().max(512).optional(),
    }), request.query);
    const cursor = decodeCursor(query.cursor);
    if (cursor && !cursor.time) throw badRequest('Invalid page cursor');
    const values = [cursor?.time ?? null, cursor?.id ?? null, PAGE_SIZE + 1];
    if (query.kind === 'reviews') {
      const { rows } = await db.query<CursorRow & {
        title: string; body: string; rating: number; status: 'published' | 'hidden';
      }>(`select rv.id as cursor_id, rv.rating, rv.body, rv.status, p.title,
          rv.created_at as cursor_time
         from reviews rv join properties p on p.id = rv.property_id
         where (?1 is null or (rv.created_at, rv.id) < (?1, ?2))
         order by rv.created_at desc, rv.id desc limit ?3`, values);
      return { items: rows.slice(0, PAGE_SIZE).map(row => ({
        kind: 'review', id: row.cursor_id, createdAt: row.cursor_time, title: row.title,
        status: row.status, rating: row.rating, body: row.body,
      })), nextCursor: nextCursor(rows) };
    }
    const { rows } = await db.query<CursorRow & { full_name: string; role: 'tenant' | 'owner' }>(
      `select s.id as cursor_id, u.full_name, u.role,
          s.created_at as cursor_time
         from auth_sessions s join app_users u on u.id = s.user_id
         where u.role in ('tenant','owner') and s.revoked_at is null
           and s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')
           and (?1 is null or (s.created_at, s.id) < (?1, ?2))
         order by s.created_at desc, s.id desc limit ?3`, values);
    return { items: rows.slice(0, PAGE_SIZE).map(row => ({
      kind: 'session', id: row.cursor_id, createdAt: row.cursor_time, fullName: row.full_name, role: row.role,
    })), nextCursor: nextCursor(rows) };
  });

  app.post('/admin/activity/:id', async (request, reply) => {
    const admin = await requireAdmin(request);
    reply.header('cache-control', 'private, no-store');
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const { action, reason } = parse(adminAction, request.body);
    const revoke = action === 'revoke';
    await batch([
      revoke
        ? statement(`update auth_sessions set revoked_at = ${now} where id = ?1 and revoked_at is null
            and expires_at > ${now} and user_id in (select id from app_users where role in ('owner','tenant'))`, [id])
        : statement('update reviews set status = ?2 where id = ?1 and status <> ?2',
          [id,action === 'hide' ? 'hidden' : 'published']),
      ...audit(admin.id, revoke ? 'session' : 'review', id, action, reason),
    ]);
    return { ok: true };
  });

  app.get('/admin/queue', async (request) => {
    await requireAdmin(request);
    const query = request.query as { ownerCursor?: unknown; propertyCursor?: unknown };
    const ownerCursor = decodeCursor(query.ownerCursor);
    const propertyCursor = decodeCursor(query.propertyCursor);
    const result = await (async () => {
      const ownerRows = await db.query<OwnerProfileRow & { email: string; full_name: string; cursor_time: string | null; cursor_id: string }>(
        `select op.*, u.email as email, u.full_name,
                op.submitted_at as cursor_time,
                op.user_id as cursor_id
         from owner_profiles op join app_users u on u.id = op.user_id
         where op.verification_status = 'pending' and (
           ?1 is null or
           (?3 and op.submitted_at is null and op.user_id > ?1) or
           (not ?3 and (op.submitted_at is null or
             (op.submitted_at, op.user_id) > (?2, ?1)))
         )
         order by op.submitted_at asc nulls last, op.user_id asc limit ?4`,
        [ownerCursor?.id ?? null, ownerCursor?.time ?? null, ownerCursor?.time === null, PAGE_SIZE + 1],
      );
      const propertyRows = await db.query<ListingRow & { owner_name: string; cursor_time: string | null; cursor_id: string }>(
        `select ${LISTING_FIELDS}, p.pin, u.full_name as owner_name,
                p.submitted_at as cursor_time,
                p.id as cursor_id
         ${LISTING_FROM}
         join app_users u on u.id = p.owner_id
         where p.status = 'pending' and (
           ?1 is null or
           (?3 and p.submitted_at is null and p.id > ?1) or
           (not ?3 and (p.submitted_at is null or
             (p.submitted_at, p.id) > (?2, ?1)))
         )
         order by p.submitted_at asc nulls last, p.id asc limit ?4`,
        [propertyCursor?.id ?? null, propertyCursor?.time ?? null, propertyCursor?.time === null, PAGE_SIZE + 1],
      );
      const owners = ownerRows.rows.slice(0, PAGE_SIZE);
      const properties = propertyRows.rows.slice(0, PAGE_SIZE);
      const documents = await db.query<{
        owner_id: string;
        id: string;
        doc_type: string;
        reference: string;
        created_at: Date;
      }>(
        `select d.owner_id, d.id, d.doc_type, d.reference, d.created_at
         from owner_documents d
         join owner_profiles op on op.user_id = d.owner_id
         where op.user_id in (select value from json_each(?1))
         order by d.created_at desc`,
        [owners.map((owner) => owner.user_id)],
      );
      const events = await db.query<{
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
    })();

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
    await requireAdmin(request);
    const { status, cursor: rawCursor } = request.query as { status?: string; cursor?: unknown };
    const cursor = decodeCursor(rawCursor);
    const rows = await db.query<ListingRow & CursorRow>(
        `select ${LISTING_FIELDS}, p.created_at as cursor_time, p.id as cursor_id ${LISTING_FROM}
         where (?1 is null or p.status = ?1) and
           (?2 is null or (p.created_at, p.id) < (?3, ?2))
         order by p.created_at desc, p.id desc limit ?4`,
        [status ?? null, cursor?.id ?? null, cursor?.time ?? null, PAGE_SIZE + 1],
      );
    return { items: rows.rows.slice(0, PAGE_SIZE).map(mapListing), nextCursor: nextCursor(rows.rows) };
  });

  app.post('/admin/owners/:id/decision', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const input = parse(moderationDecisionSchema, request.body);
    if (input.action === 'reject' && !input.reason?.trim()) throw badRequest('A rejection reason is required');
    if (input.action === 'archive') throw badRequest('Owners are approved or rejected');
    const approved = input.action === 'approve';
    const reason = input.reason ?? null;
    await batch([
      statement(`update owner_profiles set verification_status = ?2, rejection_reason = ?3,
        verified_at = case when ?4 then ${now} end, verified_by = ?5
        where user_id = ?1 and verification_status in ('pending','rejected','approved')`,
      [id, approved ? 'approved' : 'rejected', approved ? null : reason, approved, approved ? admin.id : null]),
      ...audit(admin.id, 'owner_profile', id, input.action, reason),
      statement(`insert into notifications(user_id,kind,title,body,entity_type,entity_id)
        values (?1,?2,?3,?4,'owner_profile',?1)`, [id, approved ? 'owner_approved' : 'owner_rejected',
        approved ? 'Owner verification approved' : 'Owner verification needs attention',
        reason ?? 'You can now publish listings.']),
    ]);
    const [profile] = await db.adminQuery<OwnerProfileRow>('select * from owner_profiles where user_id = ?1', [id]);
    if (!profile) throw notFound('Owner not found');
    return { profile: mapOwnerProfile(profile) };
  });

  app.post('/admin/listings/:id/decision', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const input = parse(moderationDecisionSchema, request.body);
    if (input.action === 'reject' && !input.reason?.trim()) throw badRequest('A rejection reason is required');
    const reason = input.reason ?? null;
    const decision = {
      approve: {
        sql: `update properties set status = 'approved', published_at = coalesce(published_at,${now}),
          moderation_note = null, archived_at = null where id = ?1 and status in ('pending','rejected')
          and exists (select 1 from owner_profiles where user_id = properties.owner_id and verification_status = 'approved')`,
        kind: 'listing_approved', title: 'Listing approved', body: null,
      },
      reject: {
        sql: `update properties set status = 'rejected', moderation_note = ?2, published_at = null
          where id = ?1 and status in ('pending','approved')`,
        kind: 'listing_rejected', title: 'Listing needs changes', body: reason,
      },
      archive: {
        sql: `update properties set status = 'archived', archived_at = ${now}, published_at = null
          where id = ?1 and status <> 'archived'`,
        kind: 'listing_archived', title: 'Listing archived', body: reason ?? 'This listing is no longer shown in search.',
      },
    }[input.action];
    await batch([
      statement(decision.sql, input.action === 'reject' ? [id,reason] : [id]),
      ...audit(admin.id, 'property', id, input.action, reason),
      statement(`insert into notifications(user_id,kind,title,body,entity_type,entity_id)
        select owner_id,?2,?3,coalesce(?4,title || ' is now live in search.'),'property',id from properties where id = ?1`,
      [id,decision.kind,decision.title,decision.body]),
    ]);
    const [listing] = await db.adminQuery<ListingRow>(`select ${LISTING_FIELDS} ${LISTING_FROM} where p.id = ?1`,[id]);
    if (!listing) throw notFound('Listing not found');
    return { listing: mapListing(listing) };
  });

  app.get('/admin/stats', async (request) => {
    await requireAdmin(request);
    const rows = await (
      await db.query<{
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
        (select count(*) from app_users where role = 'tenant') as tenants,
        (select count(*) from app_users where role = 'owner') as owners,
        (select count(*) from owner_profiles where verification_status = 'pending') as pending_owners,
        (select count(*) from properties where status = 'approved' and archived_at is null) as listings,
        (select json_object(
           'drafts', count(*) filter (where p.status = 'draft'),
           'returned', count(*) filter (where p.status = 'rejected'),
           'missingRooms', count(*) filter (where p.status = 'approved' and r.property_id is null),
           'searchable', count(*) filter (where p.status = 'approved' and r.property_id is not null),
           'available', count(*) filter (where p.status = 'approved' and r.open)
         ) from properties p left join (
           select property_id, max(available_beds > 0) as open from room_types group by property_id
         ) r on r.property_id = p.id
         where p.archived_at is null and not p.is_demo) as inventory,
        (select count(*) from properties where status = 'pending') as pending_listings,
        (select count(*) from booking_requests) as bookings,
        (select count(*) from support_requests where status = 'open') as support_open`,
      )
    ).rows;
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
    await requireAdmin(request);
    const { cursor: rawCursor, status } = request.query as { cursor?: unknown; status?: string };
    if (status && !['all', 'open', 'closed'].includes(status)) throw badRequest('Invalid support status filter');
    const statusFilter = status === 'all' ? null : status ?? null;
    const cursor = decodeCursor(rawCursor);
    const rows = await (
      await db.query<{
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
                created_at as cursor_time,
                id as cursor_id
         from support_requests
         where (?1 is null or status = ?1) and
           (?2 is null or (created_at, id) < (?3, ?2))
         order by created_at desc, id desc limit ?4`,
        [statusFilter, cursor?.id ?? null, cursor?.time ?? null, PAGE_SIZE + 1],
      )
    ).rows;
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
    const changed = await db.query(`update support_requests set status = ?2 where id = ?1
        and exists (select 1 from app_users where id = ?3 and role = 'admin') returning id`, [id,status,admin.id]);
    if (!changed.rowCount) throw notFound('Support request not found');
    return { ok: true };
  });
}
