import { usePathname } from 'expo-router';
import type { GenderPolicy, ListingSummary, SortOption } from '@findnearpg/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { endpoints, errorMessage } from './api';

export type SearchFilters = {
  city: string;
  area: string;
  gender: GenderPolicy | 'any';
  maxRent: number | null;
  sort: SortOption;
};

export const DEFAULT_FILTERS: SearchFilters = {
  city: 'Bengaluru',
  area: '',
  gender: 'any',
  maxRent: null,
  sort: 'relevance',
};

const PAGE_SIZE = 10;

type SearchContextValue = {
  filters: SearchFilters;
  setFilters: (patch: Partial<SearchFilters>) => void;
  reset: () => void;
  items: ListingSummary[];
  total: number;
  page: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  activeFilters: number;
  reload: () => void;
  loadMore: () => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const visible = usePathname() === '/search';
  const [filters, setFiltersState] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [items, setItems] = useState<ListingSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requestId = useRef(0);

  const queryFor = useCallback((current: SearchFilters, nextPage: number) => {
    const params = new URLSearchParams();
    if (current.city) params.set('city', current.city);
    if (current.area.trim()) params.set('area', current.area.trim());
    if (current.gender !== 'any') params.set('gender', current.gender);
    if (current.maxRent) params.set('maxRent', String(current.maxRent));
    if (current.sort !== 'relevance') params.set('sort', current.sort);
    params.set('page', String(nextPage));
    params.set('pageSize', String(PAGE_SIZE));
    return params.toString();
  }, []);

  useEffect(() => {
    if (!visible) return;
    setLoadingMore(false);
    const controller = new AbortController();
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError(null);
    endpoints
      .search(queryFor(filters, 1), controller.signal)
      .then((result) => {
        if (requestId.current !== id) return;
        setItems(result.items);
        setTotal(result.total);
        setPage(1);
        setHasMore(result.hasMore);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || requestId.current !== id) return;
        setItems([]);
        setTotal(0);
        setHasMore(false);
        setError(errorMessage(caught));
        setLoading(false);
      });
    return () => {
      controller.abort();
      requestId.current += 1;
    };
  }, [filters, nonce, queryFor, visible]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    const id = requestId.current;
    setError(null);
    const nextPage = page + 1;
    setLoadingMore(true);
    endpoints
      .search(queryFor(filters, nextPage))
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
        setError(errorMessage(caught));
      })
      .finally(() => {
        if (id === requestId.current) setLoadingMore(false);
      });
  }, [filters, hasMore, loading, loadingMore, page, queryFor]);

  const setFilters = useCallback((patch: Partial<SearchFilters>) => {
    setFiltersState((current) => ({ ...current, ...patch }));
  }, []);

  const reset = useCallback(() => setFiltersState({ ...DEFAULT_FILTERS, city: '' }), []);

  const activeFilters = useMemo(() => {
    let count = 0;
    if (filters.city) count += 1;
    if (filters.area.trim()) count += 1;
    if (filters.gender !== 'any') count += 1;
    if (filters.maxRent) count += 1;
    if (filters.sort !== 'relevance') count += 1;
    return count;
  }, [filters]);

  const value = useMemo<SearchContextValue>(
    () => ({
      filters,
      setFilters,
      reset,
      items,
      total,
      page,
      hasMore,
      loading,
      loadingMore,
      error,
      activeFilters,
      reload: () => setNonce((value) => value + 1),
      loadMore,
    }),
    [
      filters,
      setFilters,
      reset,
      items,
      total,
      page,
      hasMore,
      loading,
      loadingMore,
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
