import type { UserRole } from './index.js';

export function webPortals(local: boolean, port: number, domain?: string): Map<string, {
  role: UserRole;
  origin: string;
}>;
export function portalPage(role: UserRole, path: string): boolean;
export const publicPages: ReadonlyMap<string, { title: string; description: string }>;
