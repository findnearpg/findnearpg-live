export type City = { city: string };
export type LocationResult = { city: string; district?: string | null } | { message: string };

export const normalizeCity = (text: string) => text.trim().toLowerCase().replace(/^bangalore$/, 'bengaluru');
