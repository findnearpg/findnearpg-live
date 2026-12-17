import type { UserRole } from './index.js';
export function publicShell(html: string, role: UserRole, route: string, origin: string, guest?: boolean): string;
export function searchForm(filters: URLSearchParams): string;
