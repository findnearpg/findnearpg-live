import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { searchParamsSchema, type Paginated } from '@findnearpg/shared';
import { bearerToken, resolveSession } from '../auth.js';
import * as db from '../db.js';
import type { SessionContext } from '../db.js';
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

    if ((params.cell && !isValidCell(params.cell)) || (params.radius && !params.cell)) {
      throw badRequest('Choose a valid map zone first');
    }
    const where = `
      where p.status = 'approved' and p.archived_at is null
        and (?1 is null or lower(p.city) = lower(?1))
        and (?2 is null or instr(lower(p.area), lower(?2)) > 0)
        and (?3 is null or p.gender_policy = ?3)
        and (?7 is null or p.food_policy = ?7)
        and not exists (select 1 from json_each(?8) wanted
          where wanted.value not in (select value from json_each(p.amenities)))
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

    const rows = await (async () => {
      let spatial = '';
      const values: unknown[] = [...filters];
      if (params.cell && params.radius) {
        const [lat, lng] = cellToLatLng(params.cell);
        values.push(lat, lng, params.radius * 1000);
        spatial = ` and p.pin is not null and json_extract(p.pin,'$.lat') between ?9-?11/110000.0 and ?9+?11/110000.0
          and 12742017.6 * asin(sqrt(min(1,
            pow(sin(radians(json_extract(p.pin,'$.lat')-?9)/2),2) +
            cos(radians(?9))*cos(radians(json_extract(p.pin,'$.lat')))*
            pow(sin(radians(json_extract(p.pin,'$.lng')-?10)/2),2)))) <= ?11`;
      } else if (params.cell) {
        values.push(params.cell);
        spatial = ' and p.h3_cell = ?9';
      }
      const list = await db.query<ListingRow & { matches: number }>(
        `select ${LISTING_FIELDS}, count(*) over() as matches ${SEARCH_FROM} ${where}${spatial}
         order by ${orderBy}, p.id
         limit ?${values.length + 1} offset ?${values.length + 2}`,
        [...values, params.pageSize, (params.page - 1) * params.pageSize],
      );
      // The window count shares the exact filters and snapshot of the page.
      // An out-of-range page has no row from which to read the total.
      let total = list.rows[0]?.matches ?? 0;
      if (!list.rowCount && params.page > 1) {
        const count = await db.query<{ matches: number }>(
          `select count(*) as matches from properties p ${where}${spatial}
           and exists (select 1 from room_types r where ${MATCHING_ROOM})`, values);
        total = count.rows[0]?.matches ?? 0;
      }
      const groups = params.page === 1 && params.city && params.map
        ? (await db.query<{ id: string; area: string; count: number; rent: number; beds: number }>(
          `with matches as (
            select p.h3_cell as id, p.area, agg.min_rent as rent, agg.available_beds as beds
            ${SEARCH_FROM} ${where} and p.h3_cell is not null
          ), ranked as (
            select *, row_number() over (partition by id order by rent) as rn,
              count(*) over (partition by id) as n, count(*) over (partition by id, area) as frequency
            from matches
          ), localized as (
            select *, first_value(area) over (partition by id order by frequency desc,area) as locality from ranked
          )
          select id, locality as area, count(*) as count, sum(beds) as beds,
            avg(rent) filter (where rn between (n+1)/2 and (n+2)/2) as rent
          from localized group by id order by count(*) desc, id limit 101`, filters)).rows : [];
      const zones = groups.slice(0, 100).map(group => ({
        ...group, rent: group.count >= 3 ? group.rent : null, beds: group.count >= 3 ? group.beds : null,
        boundary: cellToBoundary(group.id).map(([lat, lng]) => ({ lat, lng })),
      }));
      return { zones, truncated: groups.length > 100, items: list.rows, total };
    })();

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
    const rows = await db.query<{ id: string; total: number; default_city: boolean }>(
        `select p.id, count(*) over() as total, max(lower(p.city) = 'bengaluru') over() as default_city
         from properties p
         where p.status = 'approved' and p.archived_at is null and not p.is_demo
           and exists (select 1 from room_types r where r.property_id = p.id)
         order by p.id limit 1000 offset ?1`, [(page - 1) * 1000]);
    return { ids: rows.rows.map(row => row.id), pages: Math.ceil((rows.rows[0]?.total ?? 0) / 1000),
      hasDefaultResults: rows.rows[0]?.default_city === true };
  });

  app.get('/locations', async (request) => {
    const { q, page } = parse(z.object({
      q: z.string().trim().max(80).default(''),
      page: z.coerce.number().int().min(1).max(100).default(1),
    }), request.query);
    const rows = await db.query<{ city: string; area: string; listings: number }>(
        `select p.city, p.area, count(*) as listings
         from properties p
         where p.status = 'approved' and p.archived_at is null
           and (instr(lower(p.area), lower(?1)) > 0 or instr(lower(p.city), lower(?1)) > 0)
           and exists (select 1 from room_types r where r.property_id = p.id)
         group by p.city, p.area
         order by (lower(p.area) = lower(?1)) desc, count(*) desc, p.city, p.area
         limit 21 offset ?2`,
        [q, (page - 1) * 20],
      );
    return { items: rows.rows.slice(0, 20), hasMore: page < 100 && rows.rows.length > 20 };
  });

  app.get('/cities', async () => {
    const rows = await db.query<{ city: string; listings: string }>(
        `select p.city, count(*) as listings
         from properties p
         where p.status = 'approved' and p.archived_at is null
         group by p.city
         order by count(*) desc, p.city asc`,
      );
    return { items: rows.rows.map((row) => ({ city: row.city, listings: Number(row.listings) })) };
  });

  app.get('/listings/:id', async (request) => {
    const { id } = parse(z.object({ id: z.uuid({ error: 'Choose a valid listing' }) }), request.params);
    const ctx = await viewer(request);

    const result = await (async () => {
      // Keep rooms, reviews and public owner details in the same snapshot.
      const listing = await db.query<ListingRow & {
        rooms: RoomRow[]; reviews: ReviewRow[]; owner: PublicOwnerRow | null;
      }>(
        `select ${LISTING_FIELDS},
           (select json_group_array(json_object('id',id,'name',name,'sharing',sharing,'monthly_rent',monthly_rent,
             'deposit',deposit,'total_beds',total_beds,'available_beds',available_beds))
             from (select * from room_types where property_id = p.id order by sharing,name)) as rooms,
           (select json_group_array(json_object('id',id,'rating',rating,'body',body,'author_name',author_name,'created_at',created_at))
             from (select * from reviews where property_id = p.id and status = 'published' order by created_at desc limit 20)) as reviews,
           (select json_object('business_name',business_name,'contact_phone',contact_phone,'whatsapp',whatsapp,
              'area',area,'city',city,'verification_status',verification_status,'verified_at',verified_at,'bio',bio)
             from owner_profiles where user_id = p.owner_id and (verification_status = 'approved' or user_id = ?2 or ?3)) as owner
         ${LISTING_FROM} where p.id = ?1 and ((p.status = 'approved' and p.archived_at is null)
            or p.owner_id = ?2 or ?3)`,
        [id, ctx.userId, ctx.role === 'admin'],
      );
      if (listing.rows.length === 0) return null;
      const property = listing.rows[0]!;
      const detail = mapDetail(property, property.rooms, property.reviews, property.owner);
      if (ctx.role !== 'admin' && ctx.userId !== property.owner_id) detail.moderationNote = null;
      return detail;
    })();

    if (!result) throw notFound('This listing is not available');
    return { listing: result };
  });

  app.get('/listings/:id/reviews', async (request) => {
    const { id } = parse(z.object({ id: z.uuid({ error: 'Choose a valid listing' }) }), request.params);
    const ctx = await viewer(request);
    const rows = await db.query<ReviewRow>(
        `select id, rating, body, author_name, created_at from reviews
         where property_id = ?1 and status = 'published' and exists (
           select 1 from properties p where p.id = ?1 and
             ((p.status = 'approved' and p.archived_at is null) or p.owner_id = ?2 or ?3))
         order by created_at desc limit 50`,
        [id, ctx.userId, ctx.role === 'admin'],
      );
    return { items: rows.rows.map(mapReview) };
  });
}
