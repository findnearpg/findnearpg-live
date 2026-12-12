import type {
  BookingStatus,
  FoodPolicy,
  GenderPolicy,
  OwnerStatus,
  PropertyStatus,
} from '@findnearpg/shared';
import {
  BOOKING_LABELS,
  FOOD_LABELS,
  GENDER_LABELS,
  OWNER_LABELS,
  PROPERTY_LABELS,
} from '@findnearpg/shared';

export const genderLabel = (value: GenderPolicy): string => GENDER_LABELS[value];
export const foodLabel = (value: FoodPolicy): string => FOOD_LABELS[value];
export const propertyLabel = (value: PropertyStatus): string => PROPERTY_LABELS[value];
export const ownerLabel = (value: OwnerStatus): string => OWNER_LABELS[value];
export const bookingLabel = (value: BookingStatus): string => BOOKING_LABELS[value];

export const inr = (value: number): string => `₹${value.toLocaleString('en-IN')}`;
export const rent = (value: number): string => `${inr(value)}/mo`;

export function longDate(value: string | null | undefined): string {
  if (!value) return 'No date set';
  const date = new Date(value.length === 10 ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.getTime())) return 'No date set';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function dayMonth(value: string | null | undefined): string {
  if (!value) return 'No visit date';
  const date = new Date(value.length === 10 ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.getTime())) return 'No visit date';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function visitOptions(): { label: string; value: string }[] {
  const options: { label: string; value: string }[] = [];
  const weekday = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  for (let offset = 1; offset <= 3; offset += 1) {
    const date = new Date(Date.now() + 330 * 60_000 + offset * 86_400_000);
    const iso = date.toISOString().slice(0, 10);
    options.push({ label: offset === 1 ? 'Tomorrow' : weekday.format(date), value: iso });
  }
  return options;
}

export function ratingText(rating: number | null, reviewCount: number): string {
  if (rating === null) return 'No reviews yet';
  return `${rating.toFixed(1)} · ${reviewCount} review${reviewCount === 1 ? '' : 's'}`;
}

export function pluralize(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
