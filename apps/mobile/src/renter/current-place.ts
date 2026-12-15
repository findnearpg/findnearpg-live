import type { City, LocationResult } from './places';

export async function currentPlace(signal: AbortSignal, _cities: City[]): Promise<LocationResult> {
  const location = await import('expo-location');
  if (signal.aborted) throw new Error('Location cancelled');
  const access = await location.requestForegroundPermissionsAsync();
  if (signal.aborted) throw new Error('Location cancelled');
  if (!access.granted) {
    return { message: 'Location access is off. Search manually or allow location in your phone settings.' };
  }
  if (!await location.hasServicesEnabledAsync()) {
    return { message: 'Turn on location services or search manually.' };
  }
  if (signal.aborted) throw new Error('Location cancelled');
  const watch = new AbortController();
  signal.addEventListener('abort', () => watch.abort(), { once: true });
  const coords = await new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error()), { once: true });
    location.watchPositionAsync({ accuracy: location.Accuracy.Balanced }, point => resolve(point.coords), reject)
      .then(subscription => {
        if (watch.signal.aborted) subscription.remove();
        else watch.signal.addEventListener('abort', () => subscription.remove(), { once: true });
      }).catch(reject);
  });
  if (signal.aborted) throw new Error('Location cancelled');
  watch.abort();
  const [place] = await location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude });
  if (signal.aborted) throw new Error('Location cancelled');
  const city = place?.city || place?.subregion;
  if (!city) throw new Error('City unavailable');
  return { city, district: place?.district };
}
