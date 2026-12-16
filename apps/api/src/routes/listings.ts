import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { searchParamsSchema, type Paginated } from '@findnearpg/shared';
import { bearerToken, resolveSession } from '../auth.js';
import { withUser, type SessionContext } from '../db.js';
import { cellToBoundary, cellToLatLng, isValidCell } from 'h3-js';
import { badRequest, notFound } from '../errors.js';
import { parse } from '../http.js';
import {
  LISTING_FIELDS,
  LISTING_FROM,
  MATCHING_ROOM,
  SEARCH_FROM,
  mapDetail,
  mapListing,
  mapReview,
  type ListingRow,
  type PublicOwnerRow,
  type ReviewRow,
  type RoomRow,
} from '../sql.js';

async function viewer(request: FastifyRequest): Promise<SessionContext> {
  const token = bearerToken(request);
  const user = token ? await resolveSession(token, request.portal) : null;
  return { userId: user?.id ?? null, role: user?.role ?? 'anon' };
}

export async function listingRoutes(app: FastifyInstance) {
  app.get('/search', async (request) => {
    const params = parse(searchParamsSchema, request.query);
    const ctx = await viewer(request);

    if ((params.cell && !isValidCell(params.cell)) || (params.radius && !params.cell)) {
      throw badRequest('Choose a valid map zone first');
    }
    const where = `
      where p.status = 'approved' and p.archived_at is null
        and ($1::text is null or lower(p.city) = lower($1))
        and ($2::text is null or strpos(lower(p.area), lower($2)) > 0)
        and ($3::text is null or p.gender_policy = $3)
        and ($7::text is null or p.food_policy = $7)
        and p.amenities @> $8::text[]
    `;
    const filters = [
      params.city || null,
      params.area || null,
      params.gender ?? null,
      params.maxRent ?? null,
      params.sharing ?? null,
      params.available === '1',
      params.food ?? null,
      params.amenities ?? [],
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
      let spatial = '';
      const values: unknown[] = [...filters];
      if (params.cell && params.radius) {
        const [lat, lng] = cellToLatLng(params.cell);
        values.push(lat, lng, params.radius * 1000);
        const postgis = await client.query(`select 1 from pg_extension
          where extname='postgis' and extnamespace=to_regnamespace('extensions')
            and has_schema_privilege(extnamespace, 'usage')`);
        spatial = postgis.rowCount
          ? ` and p.pin is not null and extensions.st_dwithin(
              extensions.st_setsrid(extensions.st_makepoint((p.pin->>'lng')::float8,(p.pin->>'lat')::float8),4326)::extensions.geography,
              extensions.st_setsrid(extensions.st_makepoint($10,$9),4326)::extensions.geography,$11,false)`
          : ` and p.pin is not null and (p.pin->>'lat')::float8 between $9::float8-$11::float8/110000 and $9+$11/110000
              and 12742017.6 * asin(sqrt(least(1,
                sin(radians((p.pin->>'lat')::float8-$9)/2)^2 +
                cos(radians($9))*cos(radians((p.pin->>'lat')::float8))*
                sin(radians((p.pin->>'lng')::float8-$10::float8)/2)^2))) <= $11`;
      } else if (params.cell) {
        values.push(params.cell);
        spatial = ' and p.h3_cell = $9';
      }
      const list = await client.query<ListingRow & { matches: number }>(
        `select ${LISTING_FIELDS}, count(*) over()::int as matches ${SEARCH_FROM} ${where}${spatial}
         order by ${orderBy}, p.id
         limit $${values.length + 1} offset $${values.length + 2}`,
        [...values, params.pageSize, (params.page - 1) * params.pageSize],
      );
      // The window count shares the exact filters and snapshot of the page.
      // An out-of-range page has no row from which to read the total.
      let total = list.rows[0]?.matches ?? 0;
      if (!list.rowCount && params.page > 1) {
        const count = await client.query<{ matches: number }>(
          `select count(*)::int as matches from properties p ${where}${spatial}
           and exists (select 1 from room_types r where ${MATCHING_ROOM})`, values);
        total = count.rows[0]?.matches ?? 0;
      }
      const groups = params.page === 1 && params.city && params.map
        ? (await client.query<{ id: string; area: string; count: number; rent: number; beds: number }>(
          `select p.h3_cell as id, mode() within group (order by p.area) as area,
              count(*)::int as count, sum(a.beds)::int as beds,
              percentile_cont(0.5) within group (order by a.rent) as rent
           from properties p join lateral (
             select min(r.monthly_rent) as rent, sum(r.available_beds) as beds
             from room_types r where ${MATCHING_ROOM}
           ) a on a.rent is not null
           ${where} and p.h3_cell is not null
           group by p.h3_cell order by count(*) desc, p.h3_cell limit 101`, filters)).rows : [];
      const zones = groups.slice(0, 100).map(group => ({
        ...group, rent: group.count >= 3 ? group.rent : null, beds: group.count >= 3 ? group.beds : null,
        boundary: cellToBoundary(group.id).map(([lat, lng]) => ({ lat, lng })),
      }));
      return { zones, truncated: groups.length > 100, items: list.rows, total };
    });

    return {
      zones: rows.zones, truncated: rows.truncated,
      items: rows.items.map(row => ({ ...mapListing(row), moderationNote: null })),
      page: params.page,
      pageSize: params.pageSize,
      total: rows.total,
      hasMore: params.page * params.pageSize < rows.total,
    } satisfies Paginated<ReturnType<typeof mapListing>> & { zones: import('@findnearpg/shared').Zone[]; truncated: boolean };
  });

  app.get('/public/listing-ids', async request => {
    const { page } = parse(z.object({ page: z.coerce.number().int().min(1).max(50000).default(1) }), request.query);
    const rows = await withUser({ userId: null, role: 'anon' }, client =>
      client.query<{ id: string; total: number; default_city: boolean }>(
        `select p.id, count(*) over()::int as total, bool_or(lower(p.city) = 'bengaluru') over() as default_city
         from properties p
         where p.status = 'approved' and p.archived_at is null and not p.is_demo
           and exists (select 1 from room_types r where r.property_id = p.id)
         order by p.id limit 1000 offset $1`, [(page - 1) * 1000]));
    return { ids: rows.rows.map(row => row.id), pages: Math.ceil((rows.rows[0]?.total ?? 0) / 1000),
      hasDefaultResults: rows.rows[0]?.default_city === true };
  });

  app.get('/locations', async (request) => {
    const { q, page } = parse(z.object({
      q: z.string().trim().max(80).default(''),
      page: z.coerce.number().int().min(1).max(100).default(1),
    }), request.query);
    const ctx = await viewer(request);
    const rows = await withUser(ctx, client =>
      client.query<{ city: string; area: string; listings: number }>(
        `select p.city, p.area, count(*)::int as listings
         from properties p
         where p.status = 'approved' and p.archived_at is null
           and (strpos(lower(p.area), lower($1)) > 0 or strpos(lower(p.city), lower($1)) > 0)
           and exists (select 1 from room_types r where r.property_id = p.id)
         group by p.city, p.area
         order by (lower(p.area) = lower($1)) desc, count(*) desc, p.city, p.area
         limit 21 offset $2`,
        [q, (page - 1) * 20],
      ),
    );
    return { items: rows.rows.slice(0, 20), hasMore: page < 100 && rows.rows.length > 20 };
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
      // One statement keeps availability, approved reviews and the public
      // owner profile in one RLS-protected snapshot. Omit owner rejection notes.
      const listing = await client.query<ListingRow & {
        rooms: RoomRow[]; reviews: ReviewRow[]; owner: PublicOwnerRow | null;
      }>(
        `select ${LISTING_FIELDS},
           coalesce((select json_agg(room order by room.sharing) from (
             select id, name, sharing, monthly_rent, deposit, total_beds, available_beds
             from room_types where property_id = p.id
           ) room), '[]'::json) as rooms,
           coalesce((select json_agg(review order by review.created_at desc) from (
             select id, rating, body, author_name, created_at from reviews
             where property_id = p.id and status = 'published' order by created_at desc limit 20
           ) review), '[]'::json) as reviews,
           (select row_to_json(profile) from (
             select business_name, contact_phone, whatsapp, area, city, verification_status, verified_at, bio
             from owner_profiles where user_id = p.owner_id
           ) profile) as owner
         ${LISTING_FROM} where p.id = $1`,
        [id],
      );
      if (listing.rows.length === 0) return null;
      const property = listing.rows[0]!;
      const detail = mapDetail(property, property.rooms, property.reviews, property.owner);
      if (ctx.role !== 'admin' && ctx.userId !== property.owner_id) detail.moderationNote = null;
      return detail;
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
}
