import type { FastifyInstance } from 'fastify';
import { moderationDecisionSchema } from '@findnearpg/shared';
import { requireAdmin } from '../auth.js';
import { query, withUser } from '../db.js';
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

export async function adminRoutes(app: FastifyInstance) {
  app.get('/admin/queue', async (request) => {
    const admin = await requireAdmin(request);
    const result = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      const owners = await client.query<OwnerProfileRow & { email: string; full_name: string }>(
        `select op.*, u.email, u.full_name
         from owner_profiles op join app_users u on u.id = op.user_id
         where op.verification_status = 'pending'
         order by op.submitted_at asc nulls last`,
      );
      const properties = await client.query<ListingRow & { owner_name: string }>(
        `select ${LISTING_FIELDS}, u.full_name as owner_name
         ${LISTING_FROM}
         join app_users u on u.id = p.owner_id
         where p.status = 'pending'
         order by p.submitted_at asc nulls last`,
      );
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
         where op.verification_status = 'pending'
         order by d.created_at desc`,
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
      return { owners: owners.rows, properties: properties.rows, events: events.rows, documents: documents.rows };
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
        ownerName: row.owner_name,
      })),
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
    const { status } = request.query as { status?: string };
    const rows = await withUser({ userId: admin.id, role: admin.role }, async (client) =>
      client.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM}
         where ($1::text is null or p.status = $1)
         order by p.created_at desc limit 100`,
        [status ?? null],
      ),
    );
    return { items: rows.rows.map(mapListing) };
  });

  app.post('/admin/owners/:id/decision', async (request) => {
    const admin = await requireAdmin(request);
    const { id } = request.params as { id: string };
    const input = parse(moderationDecisionSchema, request.body);
    if (input.action === 'archive') throw badRequest('Owners are approved or rejected');
    const profile = await withUser({ userId: admin.id, role: admin.role }, async (client) => {
      const result = await client.query<OwnerProfileRow>(
        'select * from fn_moderate_owner($1, $2, $3)',
        [id, input.action, input.reason ?? null],
      );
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
      const result = await client.query<ListingRow>(
        'select * from fn_moderate_property($1, $2, $3)',
        [id, input.action, input.reason ?? null],
      );
      return result.rows[0];
    });
    if (!listing) throw notFound('Listing not found');
    return { listing: mapListing(listing) };
  });

  app.get('/admin/stats', async (request) => {
    await requireAdmin(request);
    const rows = await query<{
      tenants: string;
      owners: string;
      pending_owners: string;
      listings: string;
      pending_listings: string;
      bookings: string;
      support_open: string;
    }>(
      `select
        (select count(*)::text from app_users where role = 'tenant') as tenants,
        (select count(*)::text from app_users where role = 'owner') as owners,
        (select count(*)::text from owner_profiles where verification_status = 'pending') as pending_owners,
        (select count(*)::text from properties where status = 'approved') as listings,
        (select count(*)::text from properties where status = 'pending') as pending_listings,
        (select count(*)::text from booking_requests) as bookings,
        (select count(*)::text from support_requests where status = 'open') as support_open`,
    );
    const row = rows[0]!;
    return {
      tenants: Number(row.tenants),
      owners: Number(row.owners),
      pendingOwners: Number(row.pending_owners),
      liveListings: Number(row.listings),
      pendingListings: Number(row.pending_listings),
      bookings: Number(row.bookings),
      openSupport: Number(row.support_open),
    } satisfies Record<string, number>;
  });

  app.get('/admin/support', async (request) => {
    await requireAdmin(request);
    const rows = await query<{
      id: string;
      email: string;
      category: string;
      message: string;
      status: string;
      created_at: Date;
    }>(
      'select id, email, category, message, status, created_at from support_requests order by created_at desc limit 100',
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        email: row.email,
        category: row.category,
        message: row.message,
        status: row.status,
        createdAt: iso(row.created_at),
      })),
    };
  });

  app.patch('/admin/support/:id', async (request) => {
    await requireAdmin(request);
    const { id } = request.params as { id: string };
    const { status } = (request.body ?? {}) as { status?: string };
    if (status !== 'open' && status !== 'closed') throw badRequest('Status must be open or closed');
    await query('update support_requests set status = $2 where id = $1', [id, status]);
    return { ok: true };
  });
}
