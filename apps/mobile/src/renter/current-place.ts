import type { City, LocationResult } from './places';

export async function position(signal: AbortSignal) {
  const location = await import('expo-location');
  if (signal.aborted) throw new Error('Location cancelled');
  const access = await location.requestForegroundPermissionsAsync();
  if (signal.aborted) throw new Error('Location cancelled');
  if (!access.granted) {
    return null;
  }
  if (!await location.hasServicesEnabledAsync()) {
    throw new Error('Location disabled');
  }
  if (signal.aborted) throw new Error('Location cancelled');
  const watch = new AbortController();
  signal.addEventListener('abort', () => watch.abort(), { once: true });
  const coords = await new Promise<{ latitude: number; longitude: number; accuracy: number | null }>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error()), { once: true });
    location.watchPositionAsync({ accuracy: location.Accuracy.Balanced }, point => resolve(point.coords), reject)
      .then(subscription => {
        if (watch.signal.aborted) subscription.remove();
        else watch.signal.addEventListener('abort', () => subscription.remove(), { once: true });
      }).catch(reject);
  });
  if (signal.aborted) throw new Error('Location cancelled');
  watch.abort();
  return coords;
}

export async function currentPlace(signal: AbortSignal, _cities: City[]): Promise<LocationResult> {
  const coords = await position(signal);
  if (!coords) return { message: 'Location access is off. Allow access or search manually.' };
  return placeAt(coords, signal, _cities);
}

export async function placeAt(coords: { latitude: number; longitude: number }, signal: AbortSignal, _cities: City[]): Promise<LocationResult> {
  const location = await import('expo-location');
  const [place] = await location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude });
  if (signal.aborted) throw new Error('Location cancelled');
  const city = place?.city || place?.subregion;
  if (!city) throw new Error('City unavailable');
  return { city, district: place?.district };
}

// Native autocomplete uses the approved listing inventory.
export async function areaNames(_query: string, _signal: AbortSignal): Promise<string[]> {
  return [];
}

export async function cityNames(_query: string, _signal: AbortSignal): Promise<string[]> {
  return [];
}
