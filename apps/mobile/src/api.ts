import { zonesSchema } from '@findnearpg/shared';
import { Platform } from 'react-native';
import { nativeRole } from './portal';
import { requestText, RequestTimeout } from './request';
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
const client = nativeRole ? 'app-' + nativeRole : 'web';

/**
 * On web the app is served from the same origin as the API, so requests stay
 * relative. On a device the emulator reaches the host machine at 10.0.2.2.
 */
export const API_BASE =
  Platform.OS === 'web'
    ? '/api'
    : `${(configured || (Platform.OS === 'ios' ? 'http://127.0.0.1:4000' : 'http://10.0.2.2:4000')).replace(/\/+$/, '')}/api`;

export function assetUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path}`;
}

export type PhotoRenditionWidth = 160 | 320 | 640 | 960 | 1280;

export function photoRenditionUrl(path: string, width: PhotoRenditionWidth): string {
  if (!path.startsWith('/files/')) return path;
  const separator = path.indexOf('?');
  const pathname = separator < 0 ? path : path.slice(0, separator);
  const params = new URLSearchParams(separator < 0 ? '' : path.slice(separator + 1));
  params.set('w', String(width));
  params.set('f', Platform.OS === 'web' ? 'webp' : 'jpeg');
  return `${pathname}?${params.toString()}`;
}

export function photoSource(path: string, token?: string | null) {
  const uri = assetUrl(path);
  return token && Platform.OS !== 'web' && path.startsWith('/files/')
    ? { uri, headers: { Authorization: 'Bearer ' + token, 'x-findnearpg-client': client } }
    : { uri };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: { reason?: string; retryAfterSeconds?: number; attemptsLeft?: number } | null;

  constructor(message: string, status: number, code?: string, details?: ApiError['details']) {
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
let unauthorizedHandler: ((token: string) => void) | null = null;

export function setUnauthorizedHandler(handler: ((token: string) => void) | null) {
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
  headers['x-findnearpg-client'] = client;
  if (token && token !== 'cookie') headers.authorization = `Bearer ${token}`;

  let response: Response;
  let text: string;
  try {
    ({ response, text } = await requestText(`${API_BASE}${path}`, {
      method,
      headers,
      signal,
      body: isForm ? (body as FormData) : body === undefined ? undefined : JSON.stringify(body),
    }, isForm ? 60_000 : 30_000));
  } catch (error) {
    if (error instanceof RequestTimeout) {
      throw new ApiError(method === 'GET'
        ? 'The request timed out. Check your connection and try again.'
        : 'The server did not confirm this change. Refresh to check its status before trying again.', 0, 'timeout');
    }
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('Could not reach FindNearPG. Check your connection and try again.', 0);
  }

  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const detail = payload as { error?: string; code?: string; details?: ApiError['details'] } | null;
    if (token && response.status === 401 && detail?.code === 'unauthorized')
      unauthorizedHandler?.(token);
    throw new ApiError(
      typeof detail?.error === 'string' ? detail.error : 'Something went wrong on our side. Try again in a moment.',
      response.status,
      detail?.code,
      detail?.details,
    );
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    throw new ApiError('The server returned an unreadable response. Try again.', response.status);
  return payload as T;
}

// ---------------------------------------------------------------------------
// Typed endpoint helpers
// ---------------------------------------------------------------------------
export type SessionPayload = { token: string; expiresAt: string; user: AuthUser };
export type GoogleStart = { url: string; verifier: string; state: string };
export type OtpSent = {
  ok: boolean;
  message: string;
  expiresInMinutes: number;
  resendAfterSeconds: number;
};
export type SupportReceipt = { ok: boolean; message: string; reference: string };
export type AccountDeletionResult = {
  ok: boolean;
  status: 'pending' | 'completed';
  requestId: string;
};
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
  ownersNextCursor: string | null;
  properties: (ListingSummary & { ownerName: string })[];
  propertiesNextCursor: string | null;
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
  inventory?: { drafts: number; returned: number; missingRooms: number; searchable: number; available: number };
  tenants: number;
  owners: number;
  pendingOwners: number;
  liveListings: number;
  pendingListings: number;
  bookings: number;
  openSupport: number;
};

export const endpoints = {
  device: (token: string, address: string, enabled: boolean) =>
    api<{ ok: true }>('/me/device', { method: enabled ? 'POST' : 'DELETE', token, body: { address } }),
  search: (query: string, signal?: AbortSignal) =>
    api<Paginated<ListingSummary> & { zones?: unknown; truncated?: boolean }>(`/search?${query}`, { signal })
      .then(result => ({ ...result, zones: zonesSchema.parse(result.zones ?? []) })),
  locations: (query: string, page: number, signal: AbortSignal) =>
    api<{ items: { city: string; area: string; listings: number }[]; hasMore: boolean }>(
      '/locations?q=' + encodeURIComponent(query) + '&page=' + page, { signal }),
  cities: (signal?: AbortSignal) =>
    api<{ items: { city: string; listings: number }[] }>('/cities', { signal }),
  listing: (id: string, signal?: AbortSignal, token?: string | null) =>
    api<{ listing: ListingDetail }>(`/listings/${encodeURIComponent(id)}`, { signal, token }),
  signIn: (email: string, password: string, googleChallenge?: string) =>
    api<SessionPayload>('/auth/signin', { method: 'POST', body: { email, password, ...(googleChallenge ? { googleChallenge } : {}) } }),
  googleStatus: (signal: AbortSignal) => api<{ enabled: boolean }>('/auth/google', { signal }),
  googleStart: (signal: AbortSignal) => api<GoogleStart>('/auth/google/start', { method: 'POST', signal }),
  googleFinish: (body: { verifier: string; state: string; code: string }, signal: AbortSignal) =>
    api<SessionPayload | { stepUpRequired: true; email: string; challenge: string }>('/auth/google/finish', { method: 'POST', body, signal }),
  signUp: (input: { email: string; fullName: string; password: string; role: 'tenant' | 'owner' }) =>
    api<{ ok: boolean; email: string; next: string }>('/auth/signup', { method: 'POST', body: input }),
  requestOtp: (email: string, purpose: 'signup_verify' | 'password_reset') =>
    api<OtpSent>('/auth/otp/request', {
      method: 'POST',
      body: { email, purpose },
    }),
  verifyOtp: (email: string, code: string) =>
    api<SessionPayload>('/auth/otp/verify', { method: 'POST', body: { email, code } }),
  recover: (email: string, code: string, password: string, googleChallenge?: string) =>
    api<SessionPayload>('/auth/recover', { method: 'POST', body: { email, code, password, ...(googleChallenge ? { googleChallenge } : {}) } }),
  me: (token: string, signal?: AbortSignal) => api<{ user: AuthUser }>('/auth/me', { token, signal }),
  updateProfile: (token: string, fullName: string, phone: string) =>
    api<{ user: AuthUser }>('/auth/me', { token, method: 'PATCH', body: { fullName, phone } }),
  deleteAccount: (token: string, password: string) =>
    api<AccountDeletionResult>('/auth/me/account', {
      token,
      method: 'DELETE',
      body: { password, confirmation: 'DELETE MY ACCOUNT' },
    }),
  accountDeletionStatus: (requestId: string) =>
    api<AccountDeletionResult>('/auth/account-deletion/status', {
      method: 'POST',
      body: { requestId },
    }),
  summary: (token: string) => api<{ unreadNotifications: number }>('/me/summary', { token }),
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
  rescheduleBooking: async (token: string, id: string, visitAt: string) => {
    const result = await api<{ ok: boolean; bookingId: string }>(`/bookings/${encodeURIComponent(id)}/reschedule`,
      { method: 'POST', token, body: { visitAt, termsAccepted: true } });
    if (result?.ok !== true || typeof result.bookingId !== 'string' || !result.bookingId) {
      throw new Error('Check your visit requests before trying again.');
    }
    return result;
  },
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
          return api<{ ok: boolean; photoId: string; url: string }>(`/owner/properties/${id}/photos`, {
            method: 'POST',
            token,
            body: form,
          });
        });
    }
    form.append('file', file as unknown as Blob);
    return api<{ ok: boolean; photoId: string; url: string }>(`/owner/properties/${id}/photos`, {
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
  adminQueue: (token: string, signal?: AbortSignal, cursors: { owner?: string; property?: string } = {}) => {
    const query = new URLSearchParams();
    if (cursors.owner) query.set('ownerCursor', cursors.owner);
    if (cursors.property) query.set('propertyCursor', cursors.property);
    const params = query.toString();
    const suffix = params ? `?${params}` : '';
    return api<AdminQueue>(`/admin/queue${suffix}`, { token, signal });
  },
  adminDecision: (
    token: string,
    id: string,
    action: 'approve' | 'reject' | 'archive',
    reason?: string,
  ) =>
    api<{ listing: ListingSummary }>(`/admin/listings/${id}/decision`, {
      method: 'POST',
      token,
      body: { action, reason },
    }),
  adminRestoreListing: (token: string, id: string) =>
    api<{ listing: ListingSummary }>(`/admin/listings/${id}/restore`, {
      method: 'POST',
      token,
      body: {},
    }),
  adminOwnerDecision: (token: string, id: string, action: 'approve' | 'reject', reason?: string) =>
    api<{ profile: OwnerProfile }>(`/admin/owners/${id}/decision`, {
      method: 'POST',
      token,
      body: { action, reason },
    }),
  adminListings: (token: string, signal?: AbortSignal, cursor?: string, status: 'approved' | 'archived' = 'approved') => {
    const query = new URLSearchParams({ status });
    if (cursor) query.set('cursor', cursor);
    return api<{ items: ListingSummary[]; nextCursor: string | null }>(`/admin/listings?${query}`, { token, signal });
  },
  adminSupport: (token: string, signal?: AbortSignal, cursor?: string, status = 'all') => {
    const query = new URLSearchParams({ status });
    if (cursor) query.set('cursor', cursor);
    return api<{ items: AdminTicket[]; nextCursor: string | null }>(`/admin/support?${query}`, { token, signal });
  },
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
