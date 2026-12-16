import type { ListingSummary, UserRole } from './index.js';

export function renterHead(path: string, origin: string | null, production: boolean): string;
export function pageMetadata(role: UserRole, path: string, view?: string | null, search?: string): { title: string; description: string };
export function listingMetadata(listing: ListingSummary): { title: string; description: string };
export function portalHead(role: UserRole, path: string, origin: string | null, production: boolean, view?: string | null, search?: string, listing?: ListingSummary): string;
export function notFoundPage(role: UserRole): string;
export function discovery(
  path: string,
  site: { role: UserRole; origin: string },
  production: boolean,
): { status: number; type: string; body: string } | null;
