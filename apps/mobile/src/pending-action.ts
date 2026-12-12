/**
 * Keeps a visit request in memory while the user signs in again after their
 * session expired, so they land back on the listing with the form filled in
 * instead of starting over. In memory only: it never touches storage and is
 * dropped after a single restore or after ten minutes.
 */
const MAX_AGE_MS = 10 * 60 * 1000;

export type BookingDraft = {
  userId: string;
  propertyId: string;
  roomTypeId: string | null;
  visitAt: string;
  message: string;
  terms: boolean;
  savedAt: number;
};

let draft: BookingDraft | null = null;

export function stashBookingDraft(draftWithoutTime: Omit<BookingDraft, 'savedAt'>): void {
  draft = { ...draftWithoutTime, savedAt: Date.now() };
}

export function takeBookingDraft(propertyId: string, userId: string): BookingDraft | null {
  if (!draft) return null;
  if (
    draft.userId !== userId ||
    draft.propertyId !== propertyId ||
    Date.now() - draft.savedAt > MAX_AGE_MS
  ) {
    draft = null;
    return null;
  }
  const taken = draft;
  draft = null;
  return taken;
}

export function clearBookingDraft(): void {
  draft = null;
}
