import { useLibrary } from './renter/library';
import { usePathname } from 'expo-router';
import type { ListingSummary } from '@findnearpg/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { endpoints, errorMessage } from './api';

import { DEFAULT_FILTERS, queryFor, type SearchFilters } from './search-filters';
import { initialSearchFilters, takeInitialSearch, useSearchLocation } from './search-location';
export { DEFAULT_FILTERS, SORT_LABELS, queryFor, type SearchFilters } from './search-filters';

type SearchContextValue = {
  library: ReturnType<typeof useLibrary>;
  filters: SearchFilters;
  setFilters: (patch: Partial<SearchFilters>) => void;
  reset: () => void;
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
  const [filters, setFiltersState] = useState<SearchFilters>(initialSearchFilters);
  const syncLocation = useSearchLocation(filters, setFiltersState);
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
    const query = queryFor(filters, 1);
    const initial = takeInitialSearch(query);
    if (initial) {
      resultFilters.current = filters;
      setItems(initial.items);
      setTotal(initial.total);
      setHasMore(initial.hasMore);
      setLoading(false);
      return;
    }
    setLoadingMore(false);
    setPageFailed(false);
    if (resultFilters.current !== filters) {
      setItems([]);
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
      .search(query, controller.signal)
      .then((result) => {
        if (requestId.current !== id) return;
        resultFilters.current = filters;
        setItems(result.items);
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
    const current = filters;
    const next = (() => {
      const moved = (patch.city !== undefined && patch.city !== current.city) ||
        (patch.area !== undefined && patch.area !== current.area);
      const next = { ...current, ...patch };
      if (moved && next.cell === current.cell) { next.cell = undefined; next.radius = undefined; }
      return next;
    })();
    setFiltersState(next);
    syncLocation(next);
  }, [filters, syncLocation]);

  const reset = useCallback(() => {
    const next = { ...DEFAULT_FILTERS, city: '' };
    setFiltersState(next);
    syncLocation(next);
  }, [syncLocation]);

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
      library,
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
      library,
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
