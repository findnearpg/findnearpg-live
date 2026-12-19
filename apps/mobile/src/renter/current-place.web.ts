import { popularCities, normalizeCity, type City, type LocationResult } from './places';

type Point = [string, number, number];
function point(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 3 && typeof value[0] === 'string' &&
    Number.isFinite(value[1]) && Number.isFinite(value[2]);
}

// Compare short distances locally. Neither the request for the index nor its URL includes coordinates.
function nearest(points: Point[], coords: { latitude: number; longitude: number }, limitKm: number) {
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

export function position(signal: AbortSignal) {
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
  return placeAt(coords, signal, cities);
}

export async function placeAt(coords: { latitude: number; longitude: number; accuracy: number }, signal: AbortSignal, cities: City[]): Promise<LocationResult> {
  const index = await placeIndex(signal);
  const available = new Set([...popularCities.map(normalizeCity), ...cities.map(entry => normalizeCity(entry.city))]);
  const city = nearest(index.cities.filter(([name]) => available.has(normalizeCity(name))), coords, 25) ?? nearest(index.cities, coords, 15);
  if (!city) return { message: 'No listed city found nearby. Search by city or locality instead.' };
  const district = normalizeCity(city) === 'bengaluru' && coords.accuracy <= 1500
    ? nearest(index.areas, coords, 1.5) : undefined;
  return { city, district };
}

async function placeIndex(signal: AbortSignal) {
  const response = await fetch('/assets/india-places-v1.json', { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Place index unavailable');
  const index: unknown = await response.json();
  if (!index || typeof index !== 'object' || !('cities' in index) || !('areas' in index) ||
      !Array.isArray(index.cities) || !Array.isArray(index.areas) ||
      !index.cities.every(point) || !index.areas.every(point)) throw new Error('Invalid place index');

  return { cities: index.cities, areas: index.areas };
}

export async function areaNames(query: string, signal: AbortSignal): Promise<string[]> {
  const { areas } = await placeIndex(signal);
  const term = normalizeCity(query).replace(/^[a-z] +/, '');
  if (term.length < 2) return [];
  const names = areas.map(([name]) => name).filter(name => normalizeCity(name).includes(term));
  return [...new Set(names)].slice(0, 5);
}

export async function cityNames(query: string, signal: AbortSignal): Promise<string[]> {
  const { cities } = await placeIndex(signal);
  return [...new Set(cities.map(([name]) => name).filter(name =>
    name.length <= 60 && normalizeCity(name).startsWith(normalizeCity(query))))].slice(0, 8);
}
