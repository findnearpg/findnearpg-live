export type City = { city: string };
export type LocationResult = { city: string; district?: string | null } | { message: string };

export const normalizeCity = (text: string) => text.trim().toLowerCase().replace(/^bangalore$/, 'bengaluru');

export const popularCities = ['Bengaluru', 'Hyderabad', 'Chennai', 'Mumbai', 'Pune', 'Delhi', 'Kolkata', 'Ahmedabad'];

export function isComingSoon(city: string, cities: City[]) {
  const name = normalizeCity(city);
  return !!name && name !== 'bengaluru' && !cities.some(item => normalizeCity(item.city) === name);
}
