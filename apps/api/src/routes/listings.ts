import type { FastifyInstance, FastifyRequest } from 'fastify';
import { searchParamsSchema, type Paginated } from '@findnearpg/shared';
import { bearerToken, resolveSession } from '../auth.js';
import { withUser, type SessionContext } from '../db.js';
import { notFound } from '../errors.js';
import { parse } from '../http.js';
import {
  LISTING_FIELDS,
  LISTING_FROM,
  mapDetail,
  mapListing,
  mapReview,
  type ListingRow,
  type OwnerProfileRow,
  type ReviewRow,
  type RoomRow,
} from '../sql.js';

async function viewer(request: FastifyRequest): Promise<SessionContext> {
  const token = bearerToken(request);
  const user = token ? await resolveSession(token) : null;
  return { userId: user?.id ?? null, role: user?.role ?? 'anon' };
}

export async function listingRoutes(app: FastifyInstance) {
  app.get('/search', async (request) => {
    const params = parse(searchParamsSchema, request.query);
    const ctx = await viewer(request);

    const where = `
      where p.status = 'approved' and p.archived_at is null
        and ($1::text is null or lower(p.city) = lower($1))
        and ($2::text is null or p.area ilike '%' || $2 || '%')
        and ($3::text is null or p.gender_policy = $3)
        and ($4::int is null or exists (
          select 1 from room_types r2
          where r2.property_id = p.id and r2.monthly_rent <= $4
        ))
    `;
    const filters = [
      params.city || null,
      params.area || null,
      params.gender ?? null,
      params.maxRent ?? null,
    ];
    const orderBy =
      params.sort === 'price_asc'
        ? 'agg.min_rent asc, p.created_at desc'
        : params.sort === 'price_desc'
          ? 'agg.min_rent desc, p.created_at desc'
          : params.sort === 'rating'
            ? 'rv.rating desc nulls last, rv.review_count desc, p.created_at desc'
            : 'rv.rating desc nulls last, p.published_at desc nulls last, p.created_at desc';

    const rows = await withUser(ctx, async (client) => {
      const list = await client.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM} ${where}
         order by ${orderBy}, p.id
         limit $5 offset $6`,
        [...filters, params.pageSize, (params.page - 1) * params.pageSize],
      );
      const total = await client.query<{ count: string }>(
        `select count(*)::text as count from properties p ${where} and exists (select 1 from room_types r where r.property_id = p.id)`,
        filters,
      );
      return { items: list.rows, total: Number(total.rows[0]?.count ?? 0) };
    });

    return {
      items: rows.items.map(mapListing),
      page: params.page,
      pageSize: params.pageSize,
      total: rows.total,
      hasMore: params.page * params.pageSize < rows.total,
    } satisfies Paginated<ReturnType<typeof mapListing>>;
  });

  app.get('/cities', async (request) => {
    const ctx = await viewer(request);
    const rows = await withUser(ctx, async (client) =>
      client.query<{ city: string; listings: string }>(
        `select p.city, count(*)::text as listings
         from properties p
         where p.status = 'approved' and p.archived_at is null
         group by p.city
         order by count(*) desc, p.city asc`,
      ),
    );
    return { items: rows.rows.map((row) => ({ city: row.city, listings: Number(row.listings) })) };
  });

  app.get('/listings/:id', async (request) => {
    const { id } = request.params as { id: string };
    const ctx = await viewer(request);

    const result = await withUser(ctx, async (client) => {
      const listing = await client.query<ListingRow>(
        `select ${LISTING_FIELDS} ${LISTING_FROM} where p.id = $1`,
        [id],
      );
      if (listing.rows.length === 0) return null;
      const property = listing.rows[0]!;
      const rooms = await client.query<RoomRow>(
        'select id, name, sharing, monthly_rent, deposit, total_beds, available_beds from room_types where property_id = $1 order by sharing asc',
        [id],
      );
      const reviews = await client.query<ReviewRow>(
        `select id, rating, body, author_name, created_at from reviews
         where property_id = $1 and status = 'published' order by created_at desc limit 20`,
        [id],
      );
      const owner = await client.query<OwnerProfileRow>(
        'select * from owner_profiles where user_id = $1',
        [property.owner_id],
      );
      return mapDetail(property, rooms.rows, reviews.rows, owner.rows[0] ?? null);
    });

    if (!result) throw notFound('This listing is not available');
    return { listing: result };
  });

  app.get('/listings/:id/reviews', async (request) => {
    const { id } = request.params as { id: string };
    const ctx = await viewer(request);
    const rows = await withUser(ctx, async (client) =>
      client.query<ReviewRow>(
        `select id, rating, body, author_name, created_at from reviews
         where property_id = $1 and status = 'published'
         order by created_at desc limit 50`,
        [id],
      ),
    );
    return { items: rows.rows.map(mapReview) };
  });

  app.get('/health', async () => {
    // A database login alone doesn't guarantee migrations and role grants are ready.
    await withUser({ userId: null, role: 'anon' }, (client) =>
      client.query('select id from properties limit 0'),
    );
    return { ok: true, env: process.env.APP_ENV ?? 'local' };
  });
}
