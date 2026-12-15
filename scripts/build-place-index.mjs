import { createInterface } from 'node:readline';
import { writeFile } from 'node:fs/promises';

// Feed the extracted GeoNames IN.txt on stdin. See docs/WEB_PORTALS.md for attribution.
const cities = [];
const areas = [];
for await (const line of createInterface({ input: process.stdin })) {
  const [, , name, , lat, lon, group, code, country, , , , , , population] = line.split('\t');
  if (country !== 'IN' || group !== 'P' || !name || !['PPL', 'PPLX', 'PPLC', 'PPLA', 'PPLA2', 'PPLA3'].includes(code)) continue;
  const point = [name, +Number(lat).toFixed(4), +Number(lon).toFixed(4)];
  if (Number(population) >= 15000 || code.startsWith('PPLA') || code === 'PPLC') cities.push(point);
  if (Math.abs(Number(lat) - 12.972) < 0.2 && Math.abs(Number(lon) - 77.594) < 0.21) areas.push(point);
}
if (!cities.length || !areas.length) throw new Error('Expected GeoNames India records');
await writeFile(new URL('../apps/mobile/public/assets/india-places-v1.json', import.meta.url),
  JSON.stringify({ cities, areas }) + '\n');
