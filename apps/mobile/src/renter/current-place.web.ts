import { normalizeCity, type City, type LocationResult } from './places';

type Point = [string, number, number];
function point(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 3 && typeof value[0] === 'string' &&
    Number.isFinite(value[1]) && Number.isFinite(value[2]);
}

// Compare short distances locally. Neither the request for the index nor its URL includes coordinates.
function nearest(points: Point[], coords: GeolocationCoordinates, limitKm: number) {
  const longitudeScale = Math.cos(coords.latitude * Math.PI / 180);
  let closest: string | undefined;
  for (const [name, latitude, longitude] of points) {
    const km = 111.2 * Math.hypot(latitude - coords.latitude, (longitude - coords.longitude) * longitudeScale);
    if (km <= limitKm) {
      closest = name;
      limitKm = km;
    }
  }
  return closest;
}

function position(signal: AbortSignal) {
  return new Promise<GeolocationCoordinates | null>((resolve, reject) => {
    const geo = navigator.geolocation;
    const id = geo.watchPosition(
      ({ coords }) => { stop(); resolve(coords); },
      error => {
        stop();
        if (error.code === error.PERMISSION_DENIED) resolve(null);
        else reject(error);
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 },
    );
    function stop() {
      geo.clearWatch(id);
      signal.removeEventListener('abort', cancel);
    }
    function cancel() {
      stop();
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export async function currentPlace(signal: AbortSignal, cities: City[]): Promise<LocationResult> {
  if (!window.isSecureContext || !navigator.geolocation) {
    return { message: 'Location is unavailable in this browser. Search by city or locality instead.' };
  }
  const coords = await position(signal);
  if (!coords) return { message: 'Location access is off. Allow it in site settings or search manually.' };
  if (coords.accuracy > 25000) return { message: 'Location is too imprecise. Choose a city below.' };
  const response = await fetch('/assets/india-places-v1.json', { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Place index unavailable');
  const index: unknown = await response.json();
  if (!index || typeof index !== 'object' || !('cities' in index) || !('areas' in index) ||
      !Array.isArray(index.cities) || !Array.isArray(index.areas) ||
      !index.cities.every(point) || !index.areas.every(point)) throw new Error('Invalid place index');

  const available = new Set(cities.map(entry => normalizeCity(entry.city)));
  const city = nearest(index.cities.filter(([name]) => available.has(normalizeCity(name))), coords, 25);
  if (!city) return { message: 'No listed city found nearby. Search by city or locality instead.' };
  const district = normalizeCity(city) === 'bengaluru' && coords.accuracy <= 1500
    ? nearest(index.areas, coords, 1.5) : undefined;
  return { city, district };
}
