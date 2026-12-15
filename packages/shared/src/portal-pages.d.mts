import type { UserRole } from './index.js';

export function renterHead(path: string, origin: string | null, production: boolean): string;
export function discovery(
  path: string,
  site: { role: UserRole; origin: string },
  production: boolean,
): { status: number; type: string; body: string } | null;
