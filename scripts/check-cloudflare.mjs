import { setTimeout as delay } from 'node:timers/promises';
import { hasGuestSearch, hasPublishedInventory, previewExcluded } from './release-checks.mjs';

const mode = process.argv[2];
if (!['api', 'sites'].includes(mode)) throw new Error('Specify api or sites');

async function check(host, path, valid) {
  const url = new URL(path, `https://${host}.rajesh-tv-163ff7a3.workers.dev`);
  for (let attempt = 1; attempt <= 6; attempt++) {
    let result = 'request failed';
    try {
      const response = await fetch(url, {
        redirect: 'manual', signal: AbortSignal.timeout(15000), cache: 'no-store',
      });
      result = `HTTP ${response.status}`;
      if (response.status === 200 && await valid(response)) {
        console.log(url.href, result);
        return;
      }
      if (!response.bodyUsed) await response.body?.cancel();
    } catch {
      result = 'connection or response error';
    }
    console.warn(url.href, result, `attempt ${attempt}`);
    if (attempt < 6) await delay(5000);
  }
  throw new Error(`Release check failed for ${url.href}`);
}

const healthy = async response => {
  const body = await response.json();
  return body.ok === true && body.env === 'production';
};

if (mode === 'api') {
  await check('findnearpg-api', '/api/health', healthy);
  await check('findnearpg-api', '/', healthy);
  await check('findnearpg-api', '/api/search?pageSize=1', async response => {
    const body = await response.json();
    if (body?.total === 0 && Array.isArray(body.items) && !body.items.length && body.hasMore === false) {
      console.warn('Search succeeded with empty inventory. Publication remains blocked.');
    }
    return hasPublishedInventory(body);
  });
} else {
  for (const host of ['www', 'owner', 'admin']) {
    await check(host, '/', async response => previewExcluded(response.headers) &&
      (await response.text()).includes('FindNearPG'));
    await check(host, '/robots.txt', async response => /^Disallow:\s*\/\s*$/m.test(await response.text()));
    await check(host, '/api/health', healthy);
  }
  await check('www', '/search', async response => previewExcluded(response.headers) &&
    hasGuestSearch(await response.text()));
}
