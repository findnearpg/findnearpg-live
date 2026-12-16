import type { Paginated, ListingSummary } from '@findnearpg/shared';
import { DEFAULT_FILTERS, type SearchFilters } from './search-filters';

export const initialSearchFilters = () => DEFAULT_FILTERS;

// Native navigation retains the existing in-memory search behavior.
export function useSearchLocation(_filters: SearchFilters, _restore: (filters: SearchFilters) => void) {
  return (_next: SearchFilters) => {};
}

export function takeInitialSearch(_query: string): Paginated<ListingSummary> | null { return null; }
