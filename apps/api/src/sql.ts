import type {
  GenderPolicy,
  FoodPolicy,
  ListingDetail,
  ListingSummary,
  PropertyStatus,
  RoomType,
  Review,
} from '@findnearpg/shared';
import { dateOnly, iso } from './http.js';

export type PhotoRow = { id: string; storage_path: string; alt_text: string; is_cover: boolean };

export type ListingRow = {
  pin?: import('@findnearpg/shared').Pin | null;
  h3_cell: string | null;
  id: string;
  title: string;
  description: string;
  address: string;
  city: string;
  area: string;
  gender_policy: GenderPolicy;
  food_policy: FoodPolicy;
  amenities: string[];
  status: PropertyStatus;
  moderation_note: string | null;
  is_demo: boolean;
  owner_id: string;
  min_rent: number;
  available_beds: number;
  open_rooms: number;
  photos: PhotoRow[] | null;
  rating: number | null;
  review_count: number;
  min_deposit: number | null;
};

/** Shared column set; row level security still decides which rows qualify. */
export const LISTING_FIELDS = `
  p.id, p.h3_cell, p.title, p.description, p.address, p.city, p.area, p.gender_policy,
  p.food_policy, p.amenities, p.status, p.moderation_note, p.is_demo, p.owner_id,
  agg.min_rent, agg.min_deposit, agg.available_beds, agg.open_rooms,
  ph.photos, coalesce(rv.rating, null) as rating, coalesce(rv.review_count, 0) as review_count
`;

export const MATCHING_ROOM = `r.property_id = p.id
      and ($4::int is null or r.monthly_rent <= $4)
      and ($5::int is null or r.sharing = $5)
      and (not $6::boolean or r.available_beds > 0)`;

function listingFrom(search: boolean) {
  return `
  from properties p
  join lateral (
    select min(r.monthly_rent)::int as min_rent,
           min(r.deposit)::int as min_deposit,
           coalesce(sum(r.available_beds), 0)::int as available_beds,
           count(*) filter (where r.available_beds > 0)::int as open_rooms
    from room_types r
    where ${search ? MATCHING_ROOM : 'r.property_id = p.id'}
  ) agg on agg.min_rent is not null
  left join lateral (
    select coalesce(
      json_agg(json_build_object(
        'id', x.id, 'storage_path', x.storage_path,
        'alt_text', x.alt_text, 'is_cover', x.is_cover
      ) order by x.is_cover desc, x.sort_order, x.created_at), '[]'::json) as photos
    from property_photos x
    where x.property_id = p.id
  ) ph on true
  left join lateral (
    select round(avg(v.rating)::numeric, 1)::float as rating, count(*)::int as review_count
    from reviews v
    where v.property_id = p.id and v.status = 'published'
  ) rv on true
`;

}
export const LISTING_FROM = listingFrom(false);
export const SEARCH_FROM = listingFrom(true);

export function mapListing(row: ListingRow): ListingSummary {
  const photos = (row.photos ?? []).map((photo) => ({
    id: photo.id,
    url: `/files/${photo.storage_path}`,
    alt: photo.alt_text,
    isCover: photo.is_cover,
  }));
  return {
    id: row.id,
    cell: row.h3_cell,
    title: row.title,
    city: row.city,
    area: row.area,
    genderPolicy: row.gender_policy,
    foodPolicy: row.food_policy,
    amenities: row.amenities ?? [],
    minRent: row.min_rent,
    availableBeds: row.available_beds,
    openRooms: row.open_rooms,
    rating: row.rating,
    reviewCount: row.review_count,
    photos,
    isDemo: row.is_demo,
    status: row.status,
    moderationNote: row.moderation_note,
  };
}

export type RoomRow = {
  id: string;
  name: string;
  sharing: number;
  monthly_rent: number;
  deposit: number;
  total_beds: number;
  available_beds: number;
};

export function mapRoom(row: RoomRow): RoomType {
  return {
    id: row.id,
    name: row.name,
    sharing: row.sharing,
    monthlyRent: row.monthly_rent,
    deposit: row.deposit,
    totalBeds: row.total_beds,
    availableBeds: row.available_beds,
  };
}

export type ReviewRow = {
  id: string;
  rating: number;
  body: string;
  author_name: string;
  created_at: Date | string;
};

export function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    rating: row.rating,
    body: row.body,
    author: row.author_name || 'Verified tenant',
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export type OwnerProfileRow = {
  user_id: string;
  business_name: string;
  contact_phone: string;
  whatsapp: string | null;
  city: string;
  area: string;
  bio: string | null;
  verification_status: 'draft' | 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  submitted_at: Date | string | null;
  verified_at: Date | string | null;
};

export function mapOwnerProfile(row: OwnerProfileRow) {
  return {
    id: row.user_id,
    businessName: row.business_name,
    contactPhone: row.contact_phone,
    whatsapp: row.whatsapp,
    city: row.city,
    area: row.area,
    bio: row.bio,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
    submittedAt: iso(row.submitted_at),
    verifiedAt: iso(row.verified_at),
  };
}

export type PublicOwnerRow = Pick<OwnerProfileRow, 'business_name' | 'contact_phone' | 'whatsapp' |
  'area' | 'city' | 'verification_status' | 'verified_at' | 'bio'>;

export function mapDetail(
  row: ListingRow,
  rooms: RoomRow[],
  reviews: ReviewRow[],
  owner: PublicOwnerRow | null,
): ListingDetail {
  return {
    ...mapListing(row),
    description: row.description,
    address: row.address,
    rooms: rooms.map(mapRoom),
    reviews: reviews.map(mapReview),
    owner: owner
      ? {
          businessName: owner.business_name,
          contactPhone: owner.contact_phone,
          whatsapp: owner.whatsapp,
          area: owner.area,
          city: owner.city,
          verificationStatus: owner.verification_status,
          verifiedAt: iso(owner.verified_at),
          bio: owner.bio,
        }
      : null,
  } satisfies ListingDetail;
}

export type BookingRow = {
  id: string;
  status: 'requested' | 'accepted' | 'declined' | 'completed' | 'cancelled';
  rent_at_submission: number;
  property_id: string;
  property_title: string;
  property_area: string;
  room_type_name: string;
  message: string | null;
  owner_note: string | null;
  visit_at: Date | string | null;
  created_at: Date | string;
  tenant_name?: string;
  tenant_phone?: string | null;
  review_id: string | null;
  is_live?: boolean;
};

export function mapBooking(row: BookingRow) {
  return {
    id: row.id,
    status: row.status,
    rentAtSubmission: row.rent_at_submission,
    propertyId: row.property_id,
    propertyTitle: row.property_title,
    propertyArea: row.property_area,
    roomTypeName: row.room_type_name,
    message: row.message,
    ownerNote: row.owner_note,
    visitAt: dateOnly(row.visit_at),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    tenantName: row.tenant_name,
    tenantPhone: row.tenant_phone ?? null,
    isLive: row.is_live ?? true,
    hasReview: Boolean(row.review_id),
  };
}

export const BOOKING_FIELDS = `
  b.id, b.status, b.rent_at_submission, b.property_id, b.message, b.owner_note,
  b.visit_at, b.created_at, p.title as property_title, p.area as property_area,
  coalesce(r.name, 'Room option removed') as room_type_name, rv.id as review_id
`;

export const BOOKING_FROM = `
  from booking_requests b
  join properties p on p.id = b.property_id
  left join room_types r on r.id = b.room_type_id
  left join reviews rv on rv.booking_id = b.id
`;
