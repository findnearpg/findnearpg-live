import { z } from 'zod';

// Shared contracts run under strict browser CSP and Workers dynamic-code restrictions.
// Use Zod's interpreter rather than probing or compiling with new Function.
z.config({ jitless: true });

export const BUDGET_PRESETS = [5000, 10000, 15000, 20000] as const;
export const GENDER_POLICIES = ['boys', 'girls', 'coed'] as const;
export const FOOD_POLICIES = ['veg', 'nonveg', 'both', 'none'] as const;
export const PROPERTY_STATUSES = ['draft', 'pending', 'approved', 'rejected', 'archived'] as const;
export const BOOKING_STATUSES = ['requested', 'accepted', 'declined', 'completed', 'cancelled'] as const;
export const OWNER_STATUSES = ['draft', 'pending', 'approved', 'rejected'] as const;
export const SORT_OPTIONS = ['relevance', 'price_asc', 'price_desc', 'rating'] as const;

export type GenderPolicy = (typeof GENDER_POLICIES)[number];
export type FoodPolicy = (typeof FOOD_POLICIES)[number];
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type OwnerStatus = (typeof OWNER_STATUSES)[number];
export type SortOption = (typeof SORT_OPTIONS)[number];
export type UserRole = 'tenant' | 'owner' | 'admin';

export const AMENITIES = [
  'WiFi',
  'AC',
  'Geyser',
  'Laundry',
  'Parking',
  'Power backup',
  'CCTV',
  'Housekeeping',
  'Gym',
  'Study desk',
  'Attached bathroom',
  'Fridge',
] as const;

export const POPULAR_CITIES = ['Bengaluru', 'Pune', 'Hyderabad', 'Delhi'] as const;

export const BENGALURU_AREAS = [
  'Koramangala',
  'HSR Layout',
  'Indiranagar',
  'BTM Layout',
  'Whitefield',
  'Electronic City',
  'Jayanagar',
  'Marathahalli',
  'Bellandur',
  'Hebbal',
] as const;

export const GENDER_LABELS: Record<GenderPolicy, string> = {
  boys: 'Boys',
  girls: 'Girls',
  coed: 'Co-ed',
};

export const FOOD_LABELS: Record<FoodPolicy, string> = {
  veg: 'Veg only',
  nonveg: 'Non-veg',
  both: 'Veg & non-veg',
  none: 'No meals',
};

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  requested: 'Awaiting owner',
  accepted: 'Visit confirmed',
  declined: 'Declined',
  completed: 'Visit completed',
  cancelled: 'Cancelled',
};

export const PROPERTY_LABELS: Record<PropertyStatus, string> = {
  draft: 'Draft',
  pending: 'In review',
  approved: 'Live',
  rejected: 'Needs changes',
  archived: 'Archived',
};

export const OWNER_LABELS: Record<OwnerStatus, string> = {
  draft: 'Profile not submitted',
  pending: 'Verification in review',
  approved: 'Verified owner',
  rejected: 'Verification rejected',
};

export const SUPPORT_CATEGORIES = ['account', 'listing', 'booking', 'payment', 'other'] as const;

// ---------------------------------------------------------------------------
// Validation shared by the app (inline errors) and the API (server enforcement)
// ---------------------------------------------------------------------------
export const emailSchema = z.string().trim().max(254).toLowerCase().email('Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use 72 characters or fewer');

export const signUpSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, 'Tell us your name').max(80),
  password: passwordSchema,
  role: z.enum(['tenant', 'owner']),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(72),
});

export const otpRequestSchema = z.object({
  email: emailSchema,
  purpose: z.enum(['signup_verify', 'password_reset']),
});

export const otpVerifySchema = z.object({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

export const passwordRecoverySchema = otpVerifySchema.extend({
  password: passwordSchema,
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Tell us your name').max(80),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91)?[6-9]\d{9}$/, 'Use a 10-digit Indian mobile number')
    .optional()
    .or(z.literal('')),
});

export const accountDeletionSchema = z.object({
  password: z.string().min(1, 'Enter your password').max(72),
  confirmation: z.literal('DELETE MY ACCOUNT'),
});
export type AccountDeletionInput = z.infer<typeof accountDeletionSchema>;

export const accountDeletionStatusSchema = z.object({
  requestId: z.string().uuid(),
});

export const pinSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export type Pin = z.infer<typeof pinSchema>;
const cellId = z.string().regex(/^88[0-9a-f]{13}$/);
export const zonesSchema = z.array(z.object({
  id: cellId, area: z.string(), count: z.number().int().positive(),
  rent: z.number().nonnegative().nullable(), beds: z.number().int().nonnegative().nullable(),
  boundary: z.array(pinSchema).min(5).max(10),
})).max(100);
export type Zone = z.infer<typeof zonesSchema>[number];

export const searchParamsSchema = z.object({
  map: z.literal('1').optional(),
  cell: cellId.optional(),
  radius: z.coerce.number().int().min(1).max(25).optional(),
  city: z.string().trim().max(60).optional(),
  area: z.string().trim().max(80).optional(),
  gender: z.enum(GENDER_POLICIES).optional(),
  sharing: z.coerce.number().int().min(1).max(6).optional(),
  available: z.literal('1').optional(),
  food: z.enum(FOOD_POLICIES).optional(),
  amenities: z.string().max(240).transform(value => value.split(','))
    .pipe(z.array(z.enum(AMENITIES)).max(AMENITIES.length)).optional(),
  maxRent: z.coerce.number().int().min(1000).max(500000).optional(),
  sort: z.enum(SORT_OPTIONS).default('relevance'),
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(10),
});
export type SearchParams = z.infer<typeof searchParamsSchema>;

export const roomTypeInputSchema = z.object({
  name: z.string().trim().min(2, 'Name this sharing option').max(40),
  sharing: z.coerce.number().int().min(1).max(6),
  monthlyRent: z.coerce.number().int().min(1000, 'Rent starts at ₹1,000').max(500000),
  deposit: z.coerce.number().int().min(0).max(1000000).default(0),
  totalBeds: z.coerce.number().int().min(1).max(200),
  availableBeds: z.coerce.number().int().min(0).max(200),
}).refine(room => room.availableBeds <= room.totalBeds, {
  path: ['availableBeds'], message: 'Free beds cannot exceed total beds',
});
export type RoomTypeInput = z.infer<typeof roomTypeInputSchema>;

export const propertyInputSchema = z.object({
  pin: pinSchema.nullable().optional(),
  title: z.string().trim().min(6, 'Give the PG a clear name').max(90),
  description: z.string().trim().min(20, 'Describe the PG in a few lines').max(2000),
  address: z.string().trim().min(8, 'Add the street address').max(200),
  city: z.string().trim().min(3, 'Add the city').max(60),
  area: z.string().trim().min(3, 'Add the locality').max(80),
  genderPolicy: z.enum(GENDER_POLICIES),
  foodPolicy: z.enum(FOOD_POLICIES),
  amenities: z.array(z.string().max(40)).max(20).default([]),
});
export type PropertyInput = z.infer<typeof propertyInputSchema>;

export const availabilitySchema = z.object({
  availableBeds: z.coerce.number().int().min(0).max(200),
  monthlyRent: z.coerce.number().int().min(1000).max(500000).optional(),
});

export const photoOrderSchema = z.object({
  photoIds: z.array(z.string().uuid()).min(1, 'Keep at least one photo').max(12),
});

export const ownerVerificationSchema = z.object({
  businessName: z.string().trim().min(3, 'Add your PG or business name').max(90),
  contactPhone: z
    .string()
    .trim()
    .regex(/^(\+91)?[6-9]\d{9}$/, 'Use a 10-digit mobile number'),
  whatsapp: z
    .string()
    .trim()
    .regex(/^(\+91)?[6-9]\d{9}$/, 'Use a 10-digit mobile number')
    .optional()
    .or(z.literal('')),
  city: z.string().trim().min(3).max(60),
  area: z.string().trim().min(3).max(80),
  bio: z.string().trim().max(600).optional().or(z.literal('')),
  documents: z
    .array(
      z.object({
        docType: z.enum(['id_proof', 'property_proof']),
        reference: z.string().trim().min(4, 'Add a document reference').max(120),
      }),
    )
    .min(1, 'Attach at least one verification document')
    .max(4),
});
export type OwnerVerificationInput = z.infer<typeof ownerVerificationSchema>;

export const bookingCreateSchema = z.object({
  propertyId: z.string().uuid(),
  roomTypeId: z.string().uuid(),
  termsAccepted: z.literal(true, { error: 'Accept the visit terms' }),
  message: z.string().trim().max(400).optional(),
  visitAt: z.iso.date('Pick a valid visit date').optional(),
});
export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const bookingDecisionSchema = z.object({
  action: z.enum(['accept', 'decline']),
  note: z.string().trim().max(400).optional(),
});

export const reviewCreateSchema = z.object({
  bookingId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().min(10, 'Say a little more').max(800),
});

export const moderationDecisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'archive']),
  reason: z.string().trim().max(400).optional(),
});

export const supportRequestSchema = z.object({
  email: emailSchema,
  category: z.enum(SUPPORT_CATEGORIES),
  message: z.string().trim().min(10, 'Tell us what happened').max(2000),
});

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------
export type Photo = {
  id: string;
  url: string;
  alt: string;
  isCover: boolean;
};

export type ListingSummary = {
  cell?: string | null;
  pin?: Pin | null;
  id: string;
  title: string;
  city: string;
  area: string;
  genderPolicy: GenderPolicy;
  foodPolicy: FoodPolicy;
  amenities: string[];
  minRent: number;
  availableBeds: number;
  openRooms: number;
  rating: number | null;
  reviewCount: number;
  photos: Photo[];
  isDemo: boolean;
  status: PropertyStatus;
  moderationNote: string | null;
};

export type RoomType = {
  id: string;
  name: string;
  sharing: number;
  monthlyRent: number;
  deposit: number;
  totalBeds: number;
  availableBeds: number;
};

export type PublicOwner = {
  businessName: string;
  contactPhone: string;
  whatsapp: string | null;
  area: string;
  city: string;
  verificationStatus: OwnerStatus;
  verifiedAt: string | null;
  bio: string | null;
};

export type ListingDetail = ListingSummary & {
  description: string;
  address: string;
  owner: PublicOwner | null;
  rooms: RoomType[];
  reviews: Review[];
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  author: string;
  createdAt: string;
};

export type Booking = {
  id: string;
  status: BookingStatus;
  rentAtSubmission: number;
  propertyId: string;
  propertyTitle: string;
  propertyArea: string;
  roomTypeName: string;
  message: string | null;
  ownerNote: string | null;
  visitAt: string | null;
  createdAt: string;
  tenantName?: string;
  tenantPhone?: string | null;
  hasReview: boolean;
  isLive?: boolean;
};

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string | null;
  emailVerified: boolean;
  ownerStatus: OwnerStatus | null;
};

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

export type Plan = {
  code: string;
  name: string;
  priceInr: number;
  billingPeriod: string;
  summary: string;
  entitlements: string[];
  isPurchasable: boolean;
};

export type ApiErrorBody = { error: string; code?: string; details?: unknown };
