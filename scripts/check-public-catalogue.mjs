// Exercise the real site handler with the disposable demo database. Never pass
// credentials to the adapter or make requests to a non-loopback origin.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535 && process.env.E2E_DISPOSABLE === '1');
const origin = 'http://127.0.0.1:' + port;
const id = 'aaaaaaa1-0000-4000-8000-000000000001';
const detail = '/listing/' + id;
const query = '/search?city=Bengaluru&area=Koramangala';
async function read(path, status = 200) {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, status, path);
  return response;
}

assert.equal((await (await read('/api/health')).json()).env, 'local');
const map = await (await read('/sitemap.xml')).text();
assert.ok(map.includes('/support</loc>') && !map.includes('/search</loc>') && !map.includes(detail));
assert.match((await read('/search')).headers.get('x-robots-tag'), /noindex/);
const demo = await read(detail);
assert.match(demo.headers.get('x-robots-tag'), /noindex/);
assert.ok((await demo.text()).includes('Demo listing'));
await read('/listing/00000000-0000-4000-8000-000000000000', 404);
const browser = await chromium.launch();
try {
  for (const javaScriptEnabled of [false, true]) {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ javaScriptEnabled, viewport: { width, height: 844 } });
      const errors = [];
      const covers = [];
      let searches = 0;
      page.on('pageerror', () => errors.push('page error'));
      page.on('response', response => {
        const url = new URL(response.url());
        if (url.pathname === '/api/search') searches++;
        if (url.pathname.startsWith('/api/files/' + id + '/')) covers.push(url.searchParams.get('w'));
        if (response.status() >= 400) errors.push(response.status());
      });
      const response = await page.goto(origin + query, { waitUntil: 'networkidle', timeout: 30000 });
      assert.equal(response.status(), 200);
      assert.match(response.headers()['x-robots-tag'], /noindex/);
      if (javaScriptEnabled) {
        await page.locator('#initial-search').waitFor({ state: 'detached' });
        await page.getByText(/Sunrise PG for Women/).first().waitFor();
      } else {
        await page.locator('a[href="' + detail + '"]').first().waitFor();
      }
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth), false);
      assert.equal(searches, 0, 'The first page must be reused');
      assert.deepEqual(covers, [width >= 740 ? '960' : '640']);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ width, javaScriptEnabled, searches, covers, errors }));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
