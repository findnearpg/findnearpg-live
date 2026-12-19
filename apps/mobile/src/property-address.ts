export type PropertyCoords = { latitude: number; longitude: number; accuracy: number | null };
export type PropertyAddressSuggestion = { address?: string; city?: string; area?: string };

export async function resolvePropertyAddress(
  coords: PropertyCoords,
  signal: AbortSignal,
): Promise<PropertyAddressSuggestion> {
  const location = await import('expo-location');
  const [place] = await location.reverseGeocodeAsync({
    latitude: coords.latitude,
    longitude: coords.longitude,
  });
  if (signal.aborted || !place) return {};
  const street = [place.streetNumber, place.street || place.name].filter(Boolean).join(' ');
  return {
    ...(street ? { address: street } : {}),
    ...(place.city || place.subregion ? { city: place.city || place.subregion || undefined } : {}),
    ...(place.district ? { area: place.district } : {}),
  };
}
