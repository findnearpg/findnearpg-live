// Check the visible HTML served to real visitors before application startup.
// Compare successive renders in one browser to keep font rasterization consistent.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';

const port = Number(process.argv[2]);
assert.ok(process.env.E2E_DISPOSABLE === '1' && Number.isInteger(port) && port >= 1024 && port <= 65535);
const origin = 'http://127.0.0.1:' + port;
const health = await fetch(origin + '/api/health', { redirect: 'error', signal: AbortSignal.timeout(5000) });
assert.equal((await health.json()).env, 'local');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  const errors = [];
  page.on('requestfailed', req => errors.push([new URL(req.url()).pathname, req.failure()?.errorText]));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status());
  });
  for (const path of ['/', '/search?area=Koramangala', '/legal/privacy', '/legal/terms']) {
    for (const width of [320, 720, 1440]) {
      await page.goto('about:blank');
      await page.setViewportSize({ width, height: 900 });
      const render = async () => {
        const response = await page.goto(origin + path);
        assert.equal(response.status(), 200);
        await page.locator('main h1').waitFor();
        await page.evaluate(async () => {
          await globalThis.document.fonts.ready;
          await Promise.all(Array.from(globalThis.document.images, image => image.decode()));
        });
        assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth &&
          Array.from(globalThis.document.querySelectorAll('a,button,input:not([type=hidden])')).every(el => {
            const rect = el.getBoundingClientRect();
            return !rect.width || (rect.left >= -1 && rect.right <= globalThis.innerWidth + 1);
          })), path + ' overflows at ' + width);
        return createHash('sha256').update(await page.screenshot({ animations: 'disabled' })).digest('hex');
      };
      const hash = await render();
      assert.equal(await render(), hash, path + ' visual instability at ' + width);
      console.log(path, width, hash);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
