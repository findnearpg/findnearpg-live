import { searchParamsSchema, type FoodPolicy, type GenderPolicy, type SortOption } from '@findnearpg/shared';

export type SearchFilters = {
  cell?: string;
  radius?: number;
  city: string;
  area: string;
  gender: GenderPolicy | 'any';
  sharing: number | null;
  available: boolean;
  food: FoodPolicy | null;
  amenities: string[];
  maxRent: number | null;
  sort: SortOption;
};

export const DEFAULT_FILTERS: SearchFilters = {
  cell: undefined, radius: undefined,
  city: 'Bengaluru',
  area: '',
  gender: 'any',
  sharing: null,
  available: false,
  food: null,
  amenities: [],
  maxRent: null,
  sort: 'relevance',
};

export const SORT_LABELS: Record<SortOption, string> = {
  relevance: 'Recommended',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  rating: 'Best rated',
};

const PAGE_SIZE = 10;

export function queryFor(current: SearchFilters, nextPage: number) {
  const params = new URLSearchParams();
  if (current.cell) params.set('cell', current.cell);
  if (current.cell && current.radius) params.set('radius', String(current.radius));
  if (current.city) params.set('city', current.city);
  if (current.area.trim()) params.set('area', current.area.trim());
  if (current.gender !== 'any') params.set('gender', current.gender);
  if (current.sharing) params.set('sharing', String(current.sharing));
  if (current.food) params.set('food', current.food);
  if (current.amenities.length) params.set('amenities', current.amenities.join(','));
  if (current.available) params.set('available', '1');
  if (current.maxRent) params.set('maxRent', String(current.maxRent));
  if (current.sort !== 'relevance') params.set('sort', current.sort);
  params.set('page', String(nextPage));
  params.set('pageSize', String(PAGE_SIZE));
  return params.toString();
}

// Public filters only: no account data or exact coordinates are accepted.
export function filtersFromQuery(query: string): SearchFilters {
  if (query.length > 2400) return { ...DEFAULT_FILTERS };
  const params = new URLSearchParams(query);
  // Native HTML selects submit an empty value for "Everyone" and "Any budget".
  for (const key of ['gender', 'maxRent']) {
    if (params.getAll(key).length === 1 && params.get(key) === '') params.delete(key);
  }
  const parsed = searchParamsSchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return { ...DEFAULT_FILTERS };
  const p = parsed.data;
  return {
    cell: p.cell, radius: p.cell ? p.radius ?? 3 : undefined,
    city: p.city ?? DEFAULT_FILTERS.city, area: p.area ?? '', gender: p.gender ?? 'any',
    food: p.food ?? null, amenities: p.amenities ?? [], available: p.available === '1',
    sharing: p.sharing ?? null, maxRent: p.maxRent ?? null, sort: p.sort,
  };
}

export function searchUrlQuery(filters: SearchFilters) {
  const query = new URLSearchParams(queryFor(filters, 1));
  query.set('city', filters.city); // Empty explicitly means All cities.
  query.delete('page');
  query.delete('pageSize');
  return query.toString();
}
