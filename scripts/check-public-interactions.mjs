// Exercise the anonymous Worker and its handoff to the existing Expo controls.
// Only the read-only adapter backed by a disposable local API is supported.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { hasGuestSearch } from './release-checks.mjs';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535 && process.env.E2E_DISPOSABLE === '1');
const origin = 'http://127.0.0.1:' + port;
const health = await fetch(origin + '/api/health', { redirect: 'error', signal: AbortSignal.timeout(10000) });
assert.equal(health.status, 200);
assert.equal((await health.json()).env, 'local');
const empty = await fetch(origin + '/search?area=NoMatchingLocality', {
  redirect: 'error', signal: AbortSignal.timeout(15000),
});
assert.equal(empty.status, 200);
assert.ok(hasGuestSearch(await empty.text()));

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('console', message => {
      if (message.type() === 'error') errors.push('console error');
    });
    let searches = 0;
    page.on('pageerror', error => errors.push(error.name));
    page.on('response', response => {
      const path = new URL(response.url()).pathname;
      if (path === '/api/search') searches++;
      if (response.status() >= 400) errors.push([path, response.status()]);
    });
    const read = async path => {
      const response = await page.goto(origin + path, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
    };
    const check = async () => {
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.locator('script[src*="_expo"]').count(), 0);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert.equal(await page.locator('.public-shell').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true,
          'Overflow at ' + width);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      if (engine === chromium) {
        const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
        assert.deepEqual(result.violations.map(v => [v.id, v.nodes.map(n => n.target)]), []);
      }
    };
    await read('/');
    await page.locator('#featured article').first().waitFor();
    await check();
    assert.equal(searches, 1);
    await page.getByLabel('Locality', { exact: true }).fill('Koramangala');
    await page.getByLabel('Monthly rent').selectOption('15000');
    await page.getByRole('button', { name: 'Search PGs', exact: true }).press('Enter');
    await page.locator('.catalogue-grid article h2 a').first().waitFor();
    await check();
    assert.equal(await page.locator('[name="maxRent"]').inputValue(), '15000');
    assert.equal(await page.locator('input[name="area"]').inputValue(), 'Koramangala');
    const search = new URL(page.url());
    await page.locator('.catalogue-grid h2 a').first().click();
    await page.locator('.catalogue-detail h1').waitFor();
    await check();
    await page.getByRole('link', { name: 'Request a visit', exact: true }).click();
    await page.locator('script[src*="_expo"]').first().waitFor({ state: 'attached' });
    await page.getByTestId('listing-screen').last().waitFor();
    await page.getByText(/Sunrise PG for Women/).first().waitFor();
    await read(search.pathname + search.search);
    await page.getByRole('button', { name: 'More filters' }).click();
    await page.getByText('Who is it for', { exact: true }).first().waitFor();
    await page.getByText(/Sunrise PG for Women/).first().waitFor();
    assert.equal(searches, 1, 'The full app must reuse the Worker result');
    await read('/');
    await page.locator('#recent a').first().waitFor();
    await page.getByRole('button', { name: 'Clear history' }).click();
    await read('/');
    assert.equal(await page.locator('#recent a').count(), 0);
    await page.getByRole('button', { name: 'Nearby search' }).click();
    await page.getByRole('button', { name: 'Near me', exact: true }).first().waitFor();
    await read('/');
    await page.getByRole('button', { name: 'Choose location' }).click();
    await page.getByText('Choose city', { exact: true }).first().waitFor();
    await page.keyboard.press('Escape');
    await read('/support');
    await page.getByRole('link', { name: 'Contact support' }).click();
    await page.getByText('Send message', { exact: true }).first().waitFor();
    await read('/account-deletion');
    await page.getByRole('link', { name: 'Sign in to delete account' }).click();
    await page.waitForURL('**/auth/sign-in?next=*');
    assert.equal(new URL(page.url()).searchParams.get('next'), '/account-deletion');
    assert.deepEqual(errors, []);
    await page.route('**/api/search?*', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ total: 1, items: [] }),
    }), { times: 1 });
    await read('/');
    await page.getByText(/temporarily unavailable/).first().waitFor();
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await page.locator('#featured article').first().waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'guest discovery, form, full app, support, recovery and responsive checks passed');
  } finally {
    await browser.close();
  }
}
