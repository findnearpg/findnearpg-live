import { Platform } from 'react-native';
import type {
  AuthUser,
  Booking,
  ListingDetail,
  ListingSummary,
  Notification,
  OwnerStatus,
  Paginated,
  Plan,
  Review,
  UserRole,
} from '@findnearpg/shared';

const configured = process.env.EXPO_PUBLIC_API_URL?.trim();

/**
 * On web the app is served from the same origin as the API, so requests stay
 * relative. On a device the emulator reaches the host machine at 10.0.2.2.
 */
export const API_BASE =
  Platform.OS === 'web' ? '/api' : `${configured || 'http://10.0.2.2:4000'}/api`;

export function assetUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: { reason?: string; retryAfterSeconds?: number; attemptsLeft?: number } | null;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: ApiError['details'],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details ?? null;
  }
}

/**
 * Called when an authenticated request comes back 401: the stored session is no
 * longer valid. AuthProvider registers the handler so one helper does not have
 * to sit inside every screen to notice an expired session.
 */
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export function retryAfterSeconds(error: unknown, fallback = 30): number {
  if (error instanceof ApiError && error.details?.retryAfterSeconds) {
    return Math.max(1, Math.ceil(error.details.retryAfterSeconds));
  }
  return fallback;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Try again in a moment.';
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
};

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, signal } = options;
  const headers: Record<string, string> = { accept: 'application/json' };
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      signal,
      body: isForm
        ? (body as FormData)
        : body === undefined
          ? undefined
          : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('Could not reach FindNearPG. Check your connection and try again.', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const detail = payload as
      | { error?: string; code?: string; details?: ApiError['details'] }
      | null;
    // Any failed request that carried a token may mean the session is gone
    // (expired, revoked, signed out elsewhere). Ask the server directly rather
    // than guessing from one status code, and end the session only if it says
    // the token is no longer valid. A network blip leaves the session alone.
    if (token) await confirmSession(token);
    throw new ApiError(
      detail?.error ?? 'Something went wrong on our side. Try again in a moment.',
      response.status,
      detail?.code,
      detail?.details,
    );
  }

  return payload as T;
}

let revalidating = false;

/** Ends the stored session when the server no longer recognises the token. */
async function confirmSession(token: string): Promise<void> {
  if (revalidating) return;
  revalidating = true;
  try {
    const probe = await fetch(`${API_BASE}/auth/me`, {
      headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    });
    const body = (await probe.json().catch(() => null)) as { code?: string } | null;
    // The API names a missing or expired session `unauthorized`; anything else
    // (a permission error, a server fault, a rate limit) leaves it alone.
    if (body?.code === 'unauthorized') unauthorizedHandler?.();
  } catch {
    // Unreachable server is not proof of an invalid session.
  } finally {
    revalidating = false;
  }
}

// ---------------------------------------------------------------------------
// Typed endpoint helpers
// ---------------------------------------------------------------------------
export type SessionPayload = { token: string; expiresAt: string; user: AuthUser };
export type OtpSent = {
  ok: boolean;
  message: string;
  expiresInMinutes: number;
  resendAfterSeconds: number;
};
export type SupportReceipt = { ok: boolean; message: string; reference: string };
export type AdminTicket = {
  id: string;
  email: string;
  category: string;
  message: string;
  status: 'open' | 'closed';
  createdAt: string;
};

export type OwnerProfile = {
  id: string;
  businessName: string;
  contactPhone: string;
  whatsapp: string | null;
  city: string;
  area: string;
  bio: string | null;
  verificationStatus: OwnerStatus;
  rejectionReason: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
};

export type OwnerSummary = {
  counts: {
    live: number;
    pending: number;
    drafts: number;
    openRequests: number;
    unread: number;
    rating: number | null;
    reviewCount: number;
  };
  recentRequests: Booking[];
};

export type AdminQueue = {
  owners: (OwnerProfile & { email: string; fullName: string; documents: OwnerDocument[] })[];
  properties: (ListingSummary & { ownerName: string })[];
  events: {
    id: string;
    entityType: string;
    entityId: string;
    action: string;
    reason: string | null;
    actor: string;
    createdAt: string | null;
  }[];
};

export type OwnerDocument = {
  id: string;
  docType: string;
  reference: string;
  createdAt: string | null;
};

export type PlanList = {
  items: Plan[];
  paymentsEnabled: boolean;
  notice: string;
};

export type AdminStats = {
  tenants: number;
  owners: number;
  pendingOwners: number;
  liveListings: number;
  pendingListings: number;
  bookings: number;
  openSupport: number;
};

export const endpoints = {
  search: (query: string, signal?: AbortSignal) =>
    api<Paginated<ListingSummary>>(`/search?${query}`, { signal }),
  cities: (signal?: AbortSignal) =>
    api<{ items: { city: string; listings: number }[] }>('/cities', { signal }),
  listing: (id: string, signal?: AbortSignal) =>
    api<{ listing: ListingDetail }>(`/listings/${encodeURIComponent(id)}`, { signal }),
  signIn: (email: string, password: string) =>
    api<SessionPayload>('/auth/signin', { method: 'POST', body: { email, password } }),
  signUp: (input: { email: string; fullName: string; password: string; role: 'tenant' | 'owner' }) =>
    api<{ ok: boolean; email: string; next: string }>('/auth/signup', { method: 'POST', body: input }),
  requestOtp: (email: string, purpose: 'signup_verify' | 'password_reset') =>
    api<OtpSent>('/auth/otp/request', {
      method: 'POST',
      body: { email, purpose },
    }),
  verifyOtp: (email: string, code: string) =>
    api<SessionPayload>('/auth/otp/verify', { method: 'POST', body: { email, code } }),
  recover: (email: string, code: string, password: string) =>
    api<SessionPayload>('/auth/recover', { method: 'POST', body: { email, code, password } }),
  me: (token: string, signal?: AbortSignal) =>
    api<{ user: AuthUser }>('/auth/me', { token, signal }),
  logout: (token: string) => api<{ ok: boolean }>('/auth/logout', { method: 'POST', token }),
  shortlist: (token: string, signal?: AbortSignal) =>
    api<{ items: (ListingSummary & { savedAt: string })[] }>('/me/shortlist', { token, signal }),
  save: (token: string, propertyId: string) =>
    api<{ ok: boolean; saved: boolean }>('/me/shortlist', {
      method: 'POST',
      token,
      body: { propertyId },
    }),
  unsave: (token: string, propertyId: string) =>
    api<{ ok: boolean; saved: boolean }>(`/me/shortlist/${encodeURIComponent(propertyId)}`, {
      method: 'DELETE',
      token,
    }),
  bookings: (token: string, signal?: AbortSignal) =>
    api<{ items: Booking[] }>('/me/bookings', { token, signal }),
  createBooking: (
    token: string,
    input: {
      propertyId: string;
      roomTypeId: string;
      termsAccepted: true;
      message?: string;
      visitAt?: string;
    },
  ) => api<{ booking: Booking }>('/bookings', { method: 'POST', token, body: input }),
  cancelBooking: (token: string, id: string) =>
    api<{ ok: boolean }>(`/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST', token }),
  createReview: (token: string, input: { bookingId: string; rating: number; body: string }) =>
    api<{ ok: boolean; reviewId: string }>('/reviews', { method: 'POST', token, body: input }),
  notifications: (token: string, signal?: AbortSignal) =>
    api<{ items: Notification[]; unread: number }>('/me/notifications', { token, signal }),
  markNotificationRead: (token: string, id: string) =>
    api<{ ok: boolean }>(`/me/notifications/${id}/read`, { method: 'POST', token }),
  readAllNotifications: (token: string) =>
    api<{ ok: boolean }>('/me/notifications/read-all', { method: 'POST', token }),
  ownerProfile: (token: string, signal?: AbortSignal) =>
    api<{ profile: OwnerProfile | null; documents: OwnerDocument[] }>('/owner/profile', {
      token,
      signal,
    }),
  ownerDashboard: (token: string, signal?: AbortSignal) =>
    api<OwnerSummary>('/owner/dashboard', { token, signal }),
  ownerProperties: (token: string, signal?: AbortSignal) =>
    api<{ items: ListingSummary[] }>('/owner/properties', { token, signal }),
  ownerProperty: (token: string, id: string, signal?: AbortSignal) =>
    api<{ listing: ListingDetail }>(`/owner/properties/${id}`, { token, signal }),
  updateProperty: (token: string, id: string, input: unknown) =>
    api<{ listing: ListingSummary }>(`/owner/properties/${id}`, {
      method: 'PATCH',
      token,
      body: input,
    }),
  deletePhoto: (token: string, photoId: string) =>
    api<{ ok: boolean }>(`/owner/photos/${photoId}`, { method: 'DELETE', token }),
  reorderPhotos: (token: string, propertyId: string, photoIds: string[]) =>
    api<{ ok: boolean }>(`/owner/properties/${propertyId}/photos/order`, {
      method: 'POST',
      token,
      body: { photoIds },
    }),
  addRoom: (token: string, propertyId: string, input: unknown) =>
    api<{ ok: boolean }>(`/owner/properties/${propertyId}/rooms`, {
      method: 'POST',
      token,
      body: input,
    }),
  updateRoom: (token: string, roomId: string, input: unknown) =>
    api<{ ok: boolean }>(`/owner/rooms/${roomId}`, { method: 'PATCH', token, body: input }),
  deleteRoom: (token: string, roomId: string) =>
    api<{ ok: boolean }>(`/owner/rooms/${roomId}`, { method: 'DELETE', token }),
  ownerReviews: (token: string, signal?: AbortSignal) =>
    api<{ items: (Review & { propertyTitle: string })[] }>('/owner/reviews', { token, signal }),
  ownerBookings: (token: string, signal?: AbortSignal) =>
    api<{ items: Booking[] }>('/owner/bookings', { token, signal }),
  createProperty: (token: string, input: unknown) =>
    api<{ id: string }>('/owner/properties', { method: 'POST', token, body: input }),
  submitProperty: (token: string, id: string) =>
    api<{ ok: boolean; status: string }>(`/owner/properties/${id}/submit`, {
      method: 'POST',
      token,
    }),
  archiveProperty: (token: string, id: string) =>
    api<{ ok: boolean; status: string }>(`/owner/properties/${id}/archive`, {
      method: 'POST',
      token,
    }),
  uploadPhoto: (token: string, id: string, file: { uri: string; name: string; type: string }) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      // On web the picker returns a blob URL; fetch it back into a File.
      return fetch(file.uri)
        .then((res) => res.blob())
        .then((blob) => {
          form.append('file', blob, file.name);
          return api<{ ok: boolean; photo: { id: string } }>(`/owner/properties/${id}/photos`, {
            method: 'POST',
            token,
            body: form,
          });
        });
    }
    form.append('file', file as unknown as Blob);
    return api<{ ok: boolean; photo: { id: string } }>(`/owner/properties/${id}/photos`, {
      method: 'POST',
      token,
      body: form,
    });
  },
  bookingDecision: (token: string, id: string, action: 'accept' | 'decline', note?: string) =>
    api<{ ok: boolean; status: string }>(`/owner/bookings/${id}/decision`, {
      method: 'POST',
      token,
      body: { action, note },
    }),
  completeBooking: (token: string, id: string) =>
    api<{ ok: boolean; status: string }>(`/owner/bookings/${id}/complete`, {
      method: 'POST',
      token,
    }),
  requestVerification: (token: string, input: unknown) =>
    api<{ profile: OwnerProfile }>('/owner/verification', { method: 'POST', token, body: input }),
  adminQueue: (token: string, signal?: AbortSignal) =>
    api<AdminQueue>('/admin/queue', { token, signal }),
  adminDecision: (token: string, id: string, action: 'approve' | 'reject' | 'archive', reason?: string) =>
    api<{ listing: ListingSummary }>(`/admin/listings/${id}/decision`, {
      method: 'POST',
      token,
      body: { action, reason },
    }),
  adminOwnerDecision: (token: string, id: string, action: 'approve' | 'reject', reason?: string) =>
    api<{ profile: OwnerProfile }>(`/admin/owners/${id}/decision`, {
      method: 'POST',
      token,
      body: { action, reason },
    }),
  adminListings: (token: string, signal?: AbortSignal) =>
    api<{ items: ListingSummary[] }>('/admin/listings', { token, signal }),
  adminSupport: (token: string, signal?: AbortSignal) =>
    api<{ items: AdminTicket[] }>('/admin/support', { token, signal }),
  adminSupportStatus: (token: string, id: string, status: 'open' | 'closed') =>
    api<{ ok: boolean }>(`/admin/support/${id}`, { method: 'PATCH', token, body: { status } }),
  plans: (signal?: AbortSignal) => api<PlanList>('/plans', { signal }),
  adminStats: (token: string, signal?: AbortSignal) =>
    api<AdminStats>('/admin/stats', { token, signal }),
  createSupportRequest: (
    input: { email: string; category: string; message: string },
    token?: string | null,
  ) => api<SupportReceipt>('/support', { method: 'POST', body: input, token }),
  devOutbox: (email: string, signal?: AbortSignal) =>
    api<{ items: { to: string; subject: string; body: string; createdAt: string }[] }>(
      `/dev/outbox?to=${encodeURIComponent(email)}`,
      { signal },
    ),
};

export const ROLE_LABELS: Record<UserRole, string> = {
  tenant: 'Renter',
  owner: 'Owner',
  admin: 'Admin',
};
