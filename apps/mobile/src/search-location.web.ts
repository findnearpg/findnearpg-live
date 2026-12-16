import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import type { ListingSummary, Paginated } from '@findnearpg/shared';
import { DEFAULT_FILTERS, filtersFromQuery, searchUrlQuery, type SearchFilters } from './search-filters';

export const initialSearchFilters = () => typeof window !== 'undefined' && window.location.pathname === '/search'
  ? filtersFromQuery(window.location.search.slice(1)) : DEFAULT_FILTERS;

export function takeInitialSearch(query: string): Paginated<ListingSummary> | null {
  const script = typeof document !== 'undefined' && document.getElementById('initial-search');
  if (!script) return null;
  script.remove();
  try {
    const result = JSON.parse(script.textContent || 'null');
    if (result?.query === query && result.page === 1 && result.pageSize === 10 &&
        typeof result.hasMore === 'boolean' && Number.isSafeInteger(result.total) &&
        Array.isArray(result.items) && result.items.length <= 10 && result.total >= result.items.length &&
        result.items.every((item: ListingSummary) => item?.status === 'approved' && Array.isArray(item.photos))) return result;
  } catch {
    // Fall back to the regular search request when the export and Worker differ.
  }
  return null;
}

function notifyAfterLocationMatches(expected: string) {
  let attempts = 0;
  const check = () => {
    if (window.location.pathname !== '/search' || attempts++ >= 60) return;
    if (searchUrlQuery(filtersFromQuery(window.location.search.slice(1))) === expected) {
      window.dispatchEvent(new Event('findnearpg:searchurlchange'));
      return;
    }
    window.requestAnimationFrame(check);
  };
  window.requestAnimationFrame(check);
}

export function useSearchLocation(filters: SearchFilters, restore: (filters: SearchFilters) => void) {
  const router = useRouter();
  const visible = usePathname() === '/search';
  const params = useGlobalSearchParams();
  const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key, value]] : [])).toString();
  const latest = useRef(filters);
  const wasVisible = useRef(false);
  latest.current = filters;
  useEffect(() => {
    const entering = !wasVisible.current;
    wasVisible.current = visible;
    if (!visible) return;
    if (query && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('findnearpg:searchurlchange'));
    }
    if (query) {
      const next = filtersFromQuery(query);
      if (searchUrlQuery(next) !== searchUrlQuery(latest.current)) restore(next);
      if (entering && searchUrlQuery(latest.current) !== searchUrlQuery(DEFAULT_FILTERS)) {
        const expected = searchUrlQuery(latest.current);
        if (searchUrlQuery(next) !== expected) {
          router.setParams(Object.fromEntries(new URLSearchParams(expected)));
        }
        if (typeof window !== 'undefined') notifyAfterLocationMatches(expected);
      }
    } else {
      if (entering && searchUrlQuery(latest.current) !== searchUrlQuery(DEFAULT_FILTERS)) {
        // Carry a search chosen on Home into its first shareable URL.
        const expected = searchUrlQuery(latest.current);
        router.setParams(Object.fromEntries(new URLSearchParams(expected)));
        if (typeof window !== 'undefined') notifyAfterLocationMatches(expected);
      } else if (!entering && searchUrlQuery(latest.current) !== searchUrlQuery(DEFAULT_FILTERS)) {
        restore({ ...DEFAULT_FILTERS });
      }
    }
  }, [visible, query, restore, router]);
  return useCallback((next: SearchFilters) => {
    if (!visible) return;
    const path = '/search?' + searchUrlQuery(next);
    if (window.location.pathname + window.location.search === path) return;
    // Expo Router replaces tab query entries and remounts the active route when
    // it receives a synthetic popstate. Keep filter changes in the current React
    // tree; the portal metadata listener tracks its URL separately.
    window.history.pushState({ id: 'search:' + crypto.randomUUID() }, '', path);
    window.dispatchEvent(new Event('findnearpg:searchurlchange'));
  }, [visible]);
}
