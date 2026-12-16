// Offline processing only. One consented row per terminal action or per
// finalized navigation. Never ingest URLs, queries, account IDs or IPs.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const names = ['search', 'listing_open', 'save', 'visit_request', 'owner_reply'];
const vitals = ['lcpMs', 'cls', 'inpMs'];
const maxRecords = 50000;
function requireValid(condition) {
  if (!condition) throw new Error('Invalid or conflicting metrics data');
}
function summary(values) {
  const sorted = values.sort((a, b) => a - b);
  return { count: sorted.length, p75: sorted[Math.ceil(0.75 * sorted.length) - 1] ?? null };
}

export function aggregate(records) {
  const seen = new Map();
  const groups = new Map();
  let count = 0;
  for (const row of records) {
    requireValid(++count <= maxRecords && row?.consent === true &&
      typeof row.eventId === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(row.eventId) &&
      ['mobile', 'tablet', 'desktop'].includes(row.device));
    const navigation = row.event === 'vitals';
    const allowed = ['consent', 'device', 'event', 'eventId', ...(navigation ? vitals : ['outcome'])];
    requireValid(Object.keys(row).every(key => allowed.includes(key)));
    if (navigation) {
      requireValid(vitals.some(key => row[key] !== undefined));
      for (const key of vitals) {
        if (row[key] !== undefined) requireValid(Number.isFinite(row[key]) && row[key] >= 0);
      }
    } else {
      requireValid(names.includes(row.event) && (['success', 'failure'].includes(row.outcome) ||
        (row.event === 'search' && row.outcome === 'empty')));
    }

    const signature = JSON.stringify(allowed.map(key => row[key]));
    if (seen.has(row.eventId)) {
      requireValid(seen.get(row.eventId) === signature);
      continue;
    }
    seen.set(row.eventId, signature);
    if (!groups.has(row.device)) {
      groups.set(row.device, {
        actions: Object.fromEntries(names.map(name => [name, {
          success: 0, failure: 0, ...(name === 'search' && { empty: 0 }),
        }])),
        samples: Object.fromEntries(vitals.map(key => [key, []])),
      });
    }
    const group = groups.get(row.device);
    if (navigation) {
      for (const key of vitals) if (row[key] !== undefined) group.samples[key].push(row[key]);
    } else group.actions[row.event][row.outcome]++;
  }
  return { uniqueEvents: seen.size, duplicates: count - seen.size,
    devices: Object.fromEntries([...groups].map(([device, { actions, samples }]) => [
      device, { actions, vitals: Object.fromEntries(vitals.map(key => [key, summary(samples[key])])) },
    ])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = readFileSync(0, 'utf8').trim();
    requireValid(input.length > 0 && input.length <= 16000000);
    const lines = input.split(/\r?\n/);
    requireValid(lines.length <= maxRecords);
    console.log(JSON.stringify(aggregate(lines.map(line => JSON.parse(line)))));
  } catch {
    console.error('Rejected metrics input. Use only approved, consented, minimized JSON lines.');
    process.exitCode = 1;
  }
}
