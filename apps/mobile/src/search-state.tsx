import { useLibrary } from './renter/library';
import { usePathname } from 'expo-router';
import type { FoodPolicy, GenderPolicy, ListingSummary, SortOption } from '@findnearpg/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { endpoints, errorMessage } from './api';

export type SearchFilters = {
  map?: boolean;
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
  if (current.map && current.city) params.set('map', '1');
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

type SearchContextValue = {
  library: ReturnType<typeof useLibrary>;
  filters: SearchFilters;
  setFilters: (patch: Partial<SearchFilters>) => void;
  reset: () => void;
  zones: import('@findnearpg/shared').Zone[];
  truncated: boolean;
  items: ListingSummary[];
  total: number;
  page: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  pageFailed: boolean;
  error: string | null;
  activeFilters: number;
  reload: () => void;
  loadMore: () => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const library = useLibrary();
  const visible = usePathname() === '/search';
  const [filters, setFiltersState] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [zones, setZones] = useState<import('@findnearpg/shared').Zone[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [items, setItems] = useState<ListingSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [pageFailed, setPageFailed] = useState(false);
  const resultFilters = useRef<SearchFilters | null>(null);
  const pagination = useRef<AbortController | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    if (!visible) return;
    setLoadingMore(false);
    setPageFailed(false);
    if (resultFilters.current !== filters) {
      setItems([]);
      // Zone totals exclude spatial filters. Keep the picker mounted during radius changes.
      const previous = resultFilters.current;
      if (!previous || queryFor({ ...previous, cell: undefined, radius: undefined }, 1) !==
          queryFor({ ...filters, cell: undefined, radius: undefined }, 1)) setZones([]);
      setTruncated(false);
      setTotal(0);
      setHasMore(false);
      setPage(1);
    }
    const controller = new AbortController();
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError(null);
    endpoints
      .search(queryFor(filters, 1), controller.signal)
      .then((result) => {
        if (requestId.current !== id) return;
        resultFilters.current = filters;
        setItems(result.items);
        setZones(result.zones);
        setTruncated(result.truncated === true);
        setTotal(result.total);
        setPage(1);
        setHasMore(result.hasMore);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || requestId.current !== id) return;
        setError(errorMessage(caught));
        setLoading(false);
      });
    return () => {
      pagination.current?.abort();
      pagination.current = null;
      controller.abort();
      requestId.current += 1;
    };
  }, [filters, nonce, visible]);

  const loadMore = useCallback(() => {
    if (!visible || loading || loadingMore || !hasMore || pagination.current || resultFilters.current !== filters) return;
    const controller = new AbortController();
    pagination.current = controller;
    setPageFailed(false);
    const id = requestId.current;
    setError(null);
    const nextPage = page + 1;
    setLoadingMore(true);
    endpoints
      .search(queryFor(filters, nextPage), controller.signal)
      .then((result) => {
        if (id !== requestId.current) return;
        setItems((current) => {
          const seen = new Set(current.map((item) => item.id));
          return [...current, ...result.items.filter((item) => !seen.has(item.id))];
        });
        setPage(nextPage);
        setHasMore(result.hasMore);
        setTotal(result.total);
      })
      .catch((caught: unknown) => {
        if (id !== requestId.current) return;
        setPageFailed(true);
        setError(errorMessage(caught));
      })
      .finally(() => {
        if (pagination.current === controller) pagination.current = null;
        if (id === requestId.current) setLoadingMore(false);
      });
  }, [filters, hasMore, loading, loadingMore, page, visible]);

  const setFilters = useCallback((patch: Partial<SearchFilters>) => {
    setFiltersState(current => {
      const moved = (patch.city !== undefined && patch.city !== current.city) ||
        (patch.area !== undefined && patch.area !== current.area);
      return { ...current, ...(moved ? { cell: undefined, radius: undefined } : {}), ...patch };
    });
  }, []);

  const reset = useCallback(() => setFiltersState({ ...DEFAULT_FILTERS, city: '' }), []);

  const activeFilters = useMemo(() => {
    let count = 0;
    if (filters.cell) count += 1;
    if (filters.city) count += 1;
    if (filters.area.trim()) count += 1;
    if (filters.gender !== 'any') count += 1;
    if (filters.sharing) count += 1;
    if (filters.food) count += 1;
    count += filters.amenities.length;
    if (filters.available) count += 1;
    if (filters.maxRent) count += 1;
    if (filters.sort !== 'relevance') count += 1;
    return count;
  }, [filters]);

  const value = useMemo<SearchContextValue>(
    () => ({
      library, zones, truncated,
      filters,
      setFilters,
      reset,
      items,
      total,
      page,
      hasMore,
      loading,
      loadingMore,
      pageFailed,
      error,
      activeFilters,
      reload: () => setNonce((value) => value + 1),
      loadMore,
    }),
    [
      library, zones, truncated,
      filters,
      setFilters,
      reset,
      items,
      total,
      page,
      hasMore,
      loading,
      loadingMore,
      pageFailed,
      error,
      activeFilters,
      loadMore,
    ],
  );

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch(): SearchContextValue {
  const context = useContext(SearchContext);
  if (!context) throw new Error('useSearch must be used inside SearchProvider');
  return context;
}
