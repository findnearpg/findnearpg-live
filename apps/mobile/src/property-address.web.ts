import { popularCities } from './renter/places';
import { placeAt } from './renter/current-place.web';
import type { PropertyAddressSuggestion, PropertyCoords } from './property-address';

export async function resolvePropertyAddress(
  coords: PropertyCoords,
  signal: AbortSignal,
): Promise<PropertyAddressSuggestion> {
  const place = await placeAt({
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy ?? 25_000,
  }, signal, popularCities.map(city => ({ city })));
  if (signal.aborted || 'message' in place) return {};
  return { city: place.city, ...(place.district ? { area: place.district } : {}) };
}
