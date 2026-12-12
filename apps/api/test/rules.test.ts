import { describe, expect, it, vi } from 'vitest';
import { bookingCreateSchema, roomTypeInputSchema, searchParamsSchema } from '@findnearpg/shared';
import { dateOnly } from '../src/http.js';
import { stashBookingDraft, takeBookingDraft } from '../../mobile/src/pending-action.js';

describe('shared input and account boundaries', () => {
  it('prevents room counts above capacity', () => {
    const room = { name: 'Single', sharing: 1, monthlyRent: 8000, totalBeds: 1, availableBeds: 2 };
    expect(roomTypeInputSchema.safeParse(room).success).toBe(false);
    expect(roomTypeInputSchema.parse({ ...room, availableBeds: 1 }).deposit).toBe(0);
  });
  it('preserves the local SQL calendar day and rejects impossible dates', () => {
    expect(dateOnly(new Date(2026, 11, 12))).toBe('2026-12-12');
    expect(bookingCreateSchema.shape.visitAt.safeParse('2026-02-30').success).toBe(false);
  });
  it('limits search pages and rejects unknown sort keys', () => {
    expect(searchParamsSchema.parse({ page: '2' }).page).toBe(2);
    expect(searchParamsSchema.safeParse({ pageSize: 10000 }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ sort: 'random' }).success).toBe(false);
  });
  it('restores a visit once for the same renter and expires it after ten minutes', () => {
    const draft = {
      userId: 'a',
      propertyId: 'p',
      roomTypeId: 'r',
      message: 'Private',
      terms: true,
      visitAt: '',
    };
    stashBookingDraft(draft);
    expect(takeBookingDraft('p', 'b')).toBeNull();
    stashBookingDraft(draft);
    expect(takeBookingDraft('p', 'a')).toMatchObject(draft);
    expect(takeBookingDraft('p', 'a')).toBeNull();
    vi.useFakeTimers();
    try {
      stashBookingDraft(draft);
      vi.advanceTimersByTime(601000);
      expect(takeBookingDraft('p', 'a')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
