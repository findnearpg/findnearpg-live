import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, filtersFromQuery, queryFor, searchUrlQuery } from '../../mobile/src/search-filters.js';
import { z } from 'zod';

describe('shareable public search filters', () => {
  it('keeps city, locality and active filters after an HTML form opens the full app', () => {
    expect(filtersFromQuery('city=&area=Central&gender=&maxRent=&sharing=2&interactive=filters'))
      .toEqual({ ...DEFAULT_FILTERS, city: '', area: 'Central', sharing: 2 });
  });
  it('round-trips all public filters without serializing account data or exact coordinates', () => {
    const filters = { ...DEFAULT_FILTERS, city: '', area: 'Whitefield', sharing: 2,
      maxRent: 15000, available: true, food: 'veg' as const, amenities: ['WiFi', 'Laundry'], sort: 'price_asc' as const };
    const query = searchUrlQuery(filters);
    expect(filtersFromQuery(query)).toEqual(filters);
    expect(query).not.toMatch(/page|pageSize|email|token|latitude|longitude/);
    expect(filtersFromQuery('area=Whitefield').city).toBe('Bengaluru');
    expect(filtersFromQuery('city=').city).toBe('');
    expect(queryFor(filters, 2)).toContain('page=2');
  });

  it('rejects malformed and oversized filters and strips unknown sensitive keys', () => {
    expect(filtersFromQuery('maxRent=-1')).toEqual(DEFAULT_FILTERS);
    expect(filtersFromQuery('city=' + 'a'.repeat(2500))).toEqual(DEFAULT_FILTERS);
    const query = searchUrlQuery(filtersFromQuery('city=Pune&token=secret&latitude=12.3&longitude=77.3'));
    expect(query).toBe('city=Pune');
  });

  it('validates under strict CSP without compiling dynamic code', () => {
    expect(z.config().jitless).toBe(true);
    const parser = z.object({ city: z.string().min(1) });
    expect(parser.safeParse({ city: '' }).success).toBe(false);
    expect(parser.parse({ city: 'Bengaluru' })).toEqual({ city: 'Bengaluru' });
  });
});
