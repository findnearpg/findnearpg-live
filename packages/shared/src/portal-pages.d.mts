import type { UserRole } from './index.js';

export function renterHead(path: string, origin: string | null, production: boolean): string;
export function pageMetadata(role: UserRole, path: string, view?: string | null): { title: string; description: string };
export function portalHead(role: UserRole, path: string, origin: string | null, production: boolean, view?: string | null): string;
export function notFoundPage(role: UserRole): string;
export function discovery(
  path: string,
  site: { role: UserRole; origin: string },
  production: boolean,
): { status: number; type: string; body: string } | null;
