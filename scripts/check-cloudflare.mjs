import { setTimeout as delay } from 'node:timers/promises';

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
      await response.body?.cancel();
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
  await check('findnearpg-api', '/api/search?pageSize=1', async response =>
    Array.isArray((await response.json()).items));
} else {
  for (const host of ['www', 'owner', 'admin']) {
    await check(host, '/', async response => (await response.text()).includes('FindNearPG'));
    await check(host, '/api/health', healthy);
  }
}
