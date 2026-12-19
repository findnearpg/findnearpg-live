import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import apps from '../apps/mobile/store-apps.json';
import { signAdminChallenge } from '../apps/api/src/admin-challenge';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).last();
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true }).last();
const unique = () => randomUUID().slice(0, 8);
const errors = new WeakMap<Page, string[]>();
const seedId = 'aaaaaaa1-0000-4000-8000-000000000001';
const port = Number(process.env.E2E_PORT ?? 3312);
const hosts = {
  tenant: 'http://localhost:' + port,
  priya: 'http://owner.localhost:' + port,
  admin: 'http://admin.localhost:' + port,
};
test.beforeEach(async ({ page, request }) => {
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ ok: true, env: 'local' });
  expect(
    process.env.E2E_DISPOSABLE,
    'Set E2E_DISPOSABLE=1 only on an isolated seeded local preview',
  ).toBe('1');
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page)?.push(e.message));
  page.on('response', (res) => {
    if (res.status() >= 500) errors.get(page)?.push(res.url());
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

test('Mobile app links match both stores, the portal and the publication state', async ({ page }, testInfo) => {
  const links = page.locator('a[href^="https://play.google.com/"], a[href^="https://apps.apple.com/"]');
  const check = async (scope: Locator, app: keyof typeof apps, homepage = false) => {
    const id = app === 'owner' ? 'in.findnearpg.owner' : 'in.findnearpg.app';
    const { googlePlayPublished, appStoreId } = apps[app];
    const iosPublished = /^[1-9]\d*$/.test(appStoreId);
    const expected = [
      ['Android', 'Google Play', 'google-play', googlePlayPublished
        ? 'https://play.google.com/store/apps/details?id=' + id
        : null],
      ['iOS', 'App Store', 'app-store', iosPublished
        ? 'https://apps.apple.com/app/id' + appStoreId
        : null],
    ] as const;
    const options = scope.locator('.store-buttons .store-option');
    const visible = expected.filter(([, , , , url]) => homepage || url);
    await expect(options).toHaveCount(visible.length);
    for (const [index, [platform, store, filename, url]] of visible.entries()) {
      const option = options.nth(index);
      await expect(option).toBeVisible();
      await expect(option).toContainText(platform);
      await expect(option).toContainText(store);
      const icon = option.locator('img');
      await expect(icon).toHaveAttribute('src', '/assets/stores/' + filename + '.svg');
      await expect(icon).toHaveAttribute('alt', '');
      await expect.poll(() => icon.evaluate(img => img instanceof HTMLImageElement && img.naturalWidth > 0)).toBe(true);
      if (url) {
        await expect(option).toHaveAttribute('href', url);
        await expect(option).toHaveAttribute('target', '_blank');
        await expect(option).toHaveAttribute('rel', 'noopener noreferrer');
      } else {
        await expect(option).not.toHaveAttribute('href');
        await expect(option).toHaveAttribute('aria-disabled', 'true');
        await expect(option).toContainText('Coming soon');
      }
    }
    await expect(scope.locator('a[download], a[href*=".apk"], .direct-download')).toHaveCount(0);
    await expect(scope).not.toContainText('APK');
  };
  await page.goto('/');
  await button(page, 'Mobile apps for Android and iOS').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#mobile-apps')).toBeFocused();
  await check(page.locator('#mobile-apps article.app-renter'), 'renter', true);
  await check(page.locator('#mobile-apps article.app-owner'), 'owner', true);
  for (const host of [hosts.tenant, hosts.priya, hosts.admin]) {
    const missingApk = await page.request.get(host + '/downloads/not-published-e2e-fixture.apk');
    expect(missingApk.status()).toBe(404);
  }
  const publishedCount = (['renter', 'owner'] as const).reduce((count, app) => count +
    Number(apps[app].googlePlayPublished) + Number(/^[1-9]\d*$/.test(apps[app].appStoreId)), 0);
  await expect(links).toHaveCount(publishedCount);
  if (!publishedCount) await expect(page.locator('#mobile-apps .apps-status')).toHaveText('Downloads coming soon');
  await page.setViewportSize({ width: 320, height: 844 });
  const narrowOptions = await page.locator('#mobile-apps .store-option').evaluateAll(elements =>
    elements.map(element => {
      const rect = element.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1;
    }),
  );
  expect(narrowOptions.every(Boolean)).toBe(true);
  await page.setViewportSize({ width: 1366, height: 900 });
  const rows = page.locator('#mobile-apps article .store-buttons');
  await expect(rows).toHaveCount(2);
  await expect.poll(async () => {
    const [first, second] = await rows.evaluateAll(els => els.map(el => el.getBoundingClientRect()));
    return !!first && !!second && first.left < second.left &&
      Math.abs(first.y - second.y) < 1 && Math.abs(first.width - second.width) < 1;
  }).toBe(true);
  await page.locator('#mobile-apps').screenshot({ path: testInfo.outputPath('apps-download-desktop.png') });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.locator('#mobile-apps').screenshot({ path: testInfo.outputPath('apps-download-mobile.png') });
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const [host, app] of [[hosts.tenant, 'renter'], [hosts.priya, 'owner'], [hosts.admin, null]] as const) {
    await page.goto(host + '/auth/sign-in');
    await expect(page.getByTestId('sign-in-screen')).toBeVisible();
    const portalCards = page.locator('.portal-apps');
    await expect(portalCards).toHaveCount(app ? 1 : 0);
    if (app) await check(portalCards, app);
  }
  await login(page, 'priya');
  const ownerCard = page.locator('.portal-apps');
  await expect(ownerCard).toHaveCount(1);
  await check(ownerCard, 'owner');
});

test('crawler metadata and HTTP responses respect the current portal', async ({ page, request }) => {
  const issues: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') issues.push(message.text());
  });
  page.on('requestfailed', req => issues.push(req.method() + ' ' + new URL(req.url()).pathname));
  await page.goto('/search?area=Indiranagar');
  await expect(page.getByTestId('search-screen')).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', hosts.tenant + '/search');
  await expect(page).toHaveTitle(/Search PGs in Indiranagar, Bengaluru/);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(issues).toEqual([]);
  for (const host of Object.values(hosts)) {
    const privatePage = await request.get(host + '/auth/sign-in?next=%2Faccount');
    expect(privatePage.headers()['x-robots-tag']).toContain('noindex');
    const signIn = await privatePage.text();
    expect(signIn).not.toContain('rel="canonical"');
    expect(signIn).toContain('<title>Sign in | FindNearPG');
    expect(signIn).toContain('name="description" content="Sign in to your FindNearPG account."');
    const favicon = await request.get(host + '/favicon.ico');
    expect(favicon.ok()).toBe(true);
    expect(favicon.headers()['content-type']).toMatch(/^image\//);
    const robots = await request.get(host + '/robots.txt');
    expect(await robots.text()).toContain('Disallow: /');
    expect((await request.get(host + '/sitemap.xml')).status()).toBe(404);
    const missing = await request.get(host + '/missing-page');
    expect(missing.status()).toBe(404);
    expect(await missing.text()).toContain('<h1>Page not found</h1>');
    expect((await request.post(host + '/')).status()).toBe(405);
  }
});

test('shared search survives reload, back and forward and reopens from Home', async ({ page }) => {
  await page.goto('/search?city=Bengaluru&area=Whitefield&maxRent=15000&sharing=2&food=veg');
  await expect(page).toHaveTitle(/Whitefield, Bengaluru/);
  await expect(page.getByTestId('search-screen')).toContainText('Whitefield');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveTitle(/Whitefield, Bengaluru/);
  await expect(page.getByTestId('search-screen')).toContainText('2-sharing');
  await button(page, 'Save search on this device').click();
  await expect(page.getByText('Saved on this device. Reopen from Home.', { exact: true })).toBeVisible();
  await page.goto('/');
  await button(page, 'Run search').click();
  await expect(page).toHaveURL(/area=Whitefield/);
  await expect(page).toHaveTitle(/Whitefield, Bengaluru/);
  await button(page, 'Filters').click();
  await button(page, 'Clear filters').first().click();
  await expect(page).toHaveURL(/city=(?:&|$)/);
  await expect(page).toHaveTitle(/all cities/);
  await page.goBack();
  await expect(page).toHaveTitle(/Whitefield, Bengaluru/);
  await expect(page).toHaveURL(/maxRent=15000/);
  await page.goForward();
  await expect(page).toHaveTitle(/all cities/);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test('homepage serves useful public HTML and loads one responsive skyline without CSP errors', async ({ page, browser }) => {
  const failures: string[] = [];
  const skyline: string[] = [];
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  page.on('request', request => { if (/bengaluru-\d+\./.test(request.url())) skyline.push(request.url()); });
  await page.goto('/');
  await expect(page.locator('img.skyline')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(skyline).toHaveLength(1);
  expect(failures).toEqual([]);
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const fallback = await context.newPage();
    await fallback.goto(hosts.tenant);
    await expect(fallback.getByRole('heading', { level: 1 })).toContainText('Find your PG in');
    await expect(fallback.locator('form[action="/search"]')).toBeVisible();
    await expect(fallback.locator('img.skyline')).toBeVisible();
    await expect(fallback.getByRole('link', { name: 'Browse PGs', exact: true })).toHaveAttribute('href', '/search');
  } finally { await context.close(); }
});

test('search describes loading, recovers from disconnection and retries against the API', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/search?*', async route => {
    await gate;
    await route.abort('internetdisconnected');
  }, { times: 1 });
  await page.goto('/search');
  try {
    await expect(page.getByRole('progressbar', { name: 'Loading listings' })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByText('Search did not load')).toBeVisible();
  const retry = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/search' && response.ok());
  await button(page, 'Try again').click();
  await retry;
  await expect(page.getByText(/\d+ PGs? found/)).toBeVisible();
  await expect(page.getByText('Search did not load')).toHaveCount(0);
});

async function login(p: Page, name: 'tenant' | 'priya' | 'admin', account: string = name) {
  if (name === 'admin') {
    // Only the external identity proof is a test fixture. Fastify checks the
    // password and issues the real portal cookie. No server-side test bypass.
    const secret = process.env.AUTH_SECRET;
    const email = 'admin@findnearpg.test';
    if (!secret || process.env.E2E_DISPOSABLE !== '1' || process.env.ADMIN_GOOGLE_EMAIL !== email) {
      throw new Error('Use the disposable preview’s test-only secret and administrator address');
    }
    const response = await p.request.post(hosts.admin + '/api/auth/signin', {
      headers: { origin: hosts.admin, 'x-findnearpg-client': 'web' },
      data: { email, password: 'AdminDemo123!', googleChallenge: signAdminChallenge(email, secret) },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    await p.goto(hosts.admin + '/auth/sign-in');
    await p.evaluate(() => localStorage.setItem('findnearpg.session.v1', 'cookie'));
    await p.goto(hosts.admin + '/admin');
  } else {
    await p.goto(hosts[name] + '/auth/sign-in');
    await field(p, 'Email').fill(account + '@findnearpg.test');
    await field(p, 'Password').fill((name === 'tenant' ? 'Tenant' : 'Owner') + 'Demo123!');
    await button(p, 'Sign in').click();
  }
  await expect(p).toHaveURL(
    new RegExp('/' + { tenant: 'account', priya: 'owner', admin: 'admin' }[name] + '$'),
  );
  const cookies = await p.context().cookies(hosts[name]);
  const role = name === 'priya' ? 'owner' : name;
  expect(cookies.find((c) => c.name === 'fnpg_' + role)?.httpOnly).toBe(true);
}

async function code(page: Page, email: string) {
  const sink = await page.request.get('/api/dev/outbox', { params: { to: email } });
  return (await sink.json()).items[0].body.match(/\d{6}/)[0];
}

test('owner sign-in, desktop sidebar and phone header use the renter logo and accent', async ({ page }) => {
  await page.goto(hosts.tenant + '/auth/sign-in');
  const mark = page.locator('img[alt="FindNearPG"]:visible').last();
  await expect(mark).toBeVisible();
  const image = await mark.getAttribute('src');
  const accent = await button(page, 'Sign in').evaluate(node => getComputedStyle(node).backgroundColor);
  await page.goto(hosts.priya + '/auth/sign-in');
  await expect(mark).toHaveAttribute('src', image!);
  await expect(button(page, 'Sign in')).toHaveCSS('background-color', accent);
  await login(page, 'priya');
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const logo = page.locator(width > 1000 ? '.op-side .op-brand img' : '.op-compact img');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('src', image!);
    await expect.poll(() => logo.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('.op-new').first()).toHaveCSS('background-color', accent);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('three portal sessions survive refresh and sign out independently', async ({ page, context }, testInfo) => {
  const owner = await context.newPage();
  const admin = await context.newPage();
  for (const p of [page, owner, admin]) await p.setViewportSize({ width: 1440, height: 940 });
  await login(page, 'tenant');
  await login(owner, 'priya');
  await login(admin, 'admin');
  const check = async (p: Page, role: string, screen: string) => {
    await p.reload();
    await expect(p.getByTestId(screen)).toBeVisible();
    const me = await context.request.get(new URL('/api/auth/me', p.url()).href, {
      headers: { 'x-findnearpg-client': 'web' },
    });
    expect((await me.json()).user.role).toBe(role);
    if (role !== 'tenant' && !p.url().includes('?')) {
      // A page can render before its private listing thumbnails have finished loading.
      await expect.poll(() => p.evaluate(() =>
        Array.from(document.images).some(img => img.src.includes('/api/files/') && img.naturalWidth > 0),
      )).toBe(true);
    }
    await p.screenshot({ path: testInfo.outputPath(role + (p.url().includes('?') ? '-section' : '') + '.png') });
  };
  await check(page, 'tenant', 'account-screen');
  await check(owner, 'owner', 'owner-screen');
  await check(admin, 'admin', 'admin-screen');
  await expect(admin.getByText('Saved PGs', { exact: true })).toHaveCount(0);
  await owner.getByRole('link', { name: 'My listings' }).click();
  await expect(owner.getByText('Your listings', { exact: true })).toBeVisible();
  await expect(button(owner, 'Accept visit')).toHaveCount(0);
  await owner.getByRole('link', { name: 'Visit requests' }).click();
  await expect(owner.getByText('Visit completed', { exact: true }).first()).toBeVisible();
  await owner.getByRole('link', { name: 'Overview' }).click();
  await expect(owner.getByText('Open requests', { exact: true })).toBeVisible();
  await owner.getByRole('link', { name: 'Account' }).click();
  await expect(owner.getByTestId('account-screen')).toBeVisible();
  await expect(owner.getByText('Saved PGs', { exact: true })).toHaveCount(0);
  await admin.getByRole('link', { name: 'Support requests' }).click();
  await expect(button(admin, 'All requests')).toBeVisible();
  await expect(button(admin, 'Approve listing')).toHaveCount(0);
  await button(owner, 'Sign out').click();
  await expect(owner.getByTestId('sign-in-screen')).toBeVisible();
  await check(page, 'tenant', 'account-screen');
  await check(admin, 'admin', 'admin-screen');
  await button(admin, 'Sign out').click();
  await expect(admin.getByTestId('sign-in-screen')).toBeVisible();
  await check(page, 'tenant', 'account-screen');
  expect((await context.cookies()).map(c => c.name)).toEqual(['fnpg_tenant']);
});

test('local Google callback forwards only to a fixed portal and strips unrelated parameters', async ({ request }) => {
  const callback = hosts.tenant + '/auth/sign-in';
  const base = Date.now() + '.' + 'a'.repeat(43);
  for (const [hint, origin] of [['owner', hosts.priya], ['admin', hosts.admin], ['loopback', 'http://127.0.0.1:' + port]]) {
    const state = base + '.' + hint;
    const response = await request.get(callback, {
      params: { state, code: 'test/code+1', next: 'https://invalid.test/', verifier: 'ignored' }, maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers().location).toBe(origin + '/auth/sign-in?state=' + state + '&code=test%2Fcode%2B1');
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(response.headers()['referrer-policy']).toBe('no-referrer');
  }
  for (const tail of ['', '.unknown', '.admin&state=' + base, '.owner&code=duplicate']) {
    const response = await request.get(callback + '?code=test&state=' + base + tail, { maxRedirects: 0 });
    expect(response.headers().location).toBeUndefined();
  }
});

test('Google sign-in handles cancellation, rejects mismatched state and gates the admin password', async ({ page }) => {
  const state = Date.now() + '.' + 'a'.repeat(43) + '.owner';
  const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.searchParams.set('state', state);
  await page.route('**/api/auth/google', route => route.fulfill({ json: { enabled: true } }));
  await page.route('**/api/auth/google/start', route => route.fulfill({
    json: { url: target.href, verifier: 'x'.repeat(43), state },
  }));
  let exchanged = false;
  page.on('request', request => {
    if (request.url().endsWith('/api/auth/google/finish')) exchanged = true;
  });
  const signIn = hosts.priya + '/auth/sign-in';
  // WebKit cannot fulfill intercepted requests with a redirect status.
  await page.route('https://accounts.google.com/**', route => route.fulfill({
    contentType: 'text/html',
    body: `<script>location.replace(${JSON.stringify(hosts.tenant + '/auth/sign-in?error=access_denied&state=' + state)})</script>`,
  }));
  await page.goto(hosts.priya + '/auth/sign-up');
  const google = button(page, 'Continue with Google');
  await google.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Google sign-in was cancelled/)).toBeVisible();
  await expect(page).toHaveURL(signIn);
  await expect(field(page, 'Email')).toBeEnabled();
  await page.goto(signIn + '?state=wrong&code=test');
  await expect(page.getByText(/Google sign-in expired/)).toBeVisible();
  expect(exchanged).toBe(false);
  await page.goto(hosts.admin + '/auth/sign-in');
  await expect(google).toBeVisible();
  await expect(field(page, 'Email')).toHaveCount(0);
  await expect(field(page, 'Password')).toHaveCount(0);
});

test('owner can finish signup after an unconfirmed email without repeating registration', async ({ page }) => {
  const email = unique() + '@example.test';
  const signupUrl = hosts.priya + '/api/auth/signup';
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(new URL(request.url()).pathname);
  });
  await page.route(signupUrl, async (route) => {
    // Commit the real local signup, then simulate uncertainty about the first email.
    const result = await route.fetch();
    expect(result.status()).toBe(200);
    await route.fulfill({ status: 503, json: { code: 'mail_unconfirmed', error: 'Delivery unconfirmed' } });
  }, { times: 1 });
  await page.goto(hosts.priya + '/auth/sign-up');
  await field(page, 'Full name').fill('Pending Owner');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(randomUUID());
  await button(page, 'Create account').click();
  const warning = page.getByText('We couldn’t confirm email delivery');
  await expect(warning).toBeVisible();
  expect(errors.get(page)?.shift()).toBe(signupUrl);
  await expect(page.getByRole('button', { name: /Send a new code in/ })).toBeDisabled();
  await expect(field(page, '6-digit code')).toBeEnabled();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(warning).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const resend = button(page, 'Send a new code');
  await expect(resend).toBeEnabled({ timeout: 40000 });
  expect(writes).toEqual(['/api/auth/signup']);
  await resend.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/New code sent/)).toBeVisible();
  await expect(warning).toHaveCount(0);
  await field(page, '6-digit code').fill(await code(page, email));
  await button(page, 'Confirm email').click();
  await expect(page.getByTestId('owner-screen')).toBeVisible();
  expect(writes).toEqual(['/api/auth/signup', '/api/auth/otp/request', '/api/auth/otp/verify']);
});

test('portal entry points, wrong-role login, guarded links and owner signup', async ({ page }, testInfo) => {
  await page.goto('/admin');
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.goto('/auth/sign-up?role=owner');
  await expect(page.getByText('Start with a shortlist.')).toBeVisible();
  await expect(page.getByText('List a PG', { exact: true })).toHaveCount(0);
  await page.goto('/auth/sign-in?next=%2Fowner');
  await field(page, 'Email').fill('priya@findnearpg.test');
  await field(page, 'Password').fill('OwnerDemo123!');
  await button(page, 'Sign in').click();
  await button(page, 'Open owner portal').click();
  await expect(page).toHaveURL(hosts.priya + '/auth/sign-in');
  await expect(page.getByText('Owner sign in', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('owner-login.png') });
  await page.goto(hosts.admin + '/auth/sign-up');
  await expect(page.getByText('Admin sign in', { exact: true })).toBeVisible();
  await expect(button(page, 'Create an account')).toHaveCount(0);
  await expect(field(page, 'Password')).toHaveCount(0);
  const denied = await page.request.post(hosts.admin + '/api/auth/signin', {
    headers: { origin: hosts.admin, 'x-findnearpg-client': 'web' },
    data: { email: 'tenant@findnearpg.test', password: 'TenantDemo123!' },
  });
  expect(denied.status()).toBe(401);
  expect(await page.context().cookies()).toHaveLength(0);
  await page.goto('/');
  await button(page, 'List your PG').first().click();
  await button(page, 'Create an owner account').click();
  const email = unique() + '@example.test';
  await field(page, 'Full name').fill('Portal Owner');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill('RoomExample741!');
  await button(page, 'Create account').click();
  await expect(page).toHaveURL(/verify/);
  await field(page, '6-digit code').fill(await code(page, email));
  await button(page, 'Confirm email').click();
  await expect(page.getByTestId('owner-screen')).toBeVisible();
  await expect(button(page, 'Complete verification')).toBeVisible();
  await button(page, 'Complete verification').click();
  await button(page, 'Submit for verification').click();
  await expect(field(page, 'Contact phone')).toBeFocused();
  await expect(page.getByText('Enter at least 3 characters for the locality.')).toBeVisible();
  await field(page, 'PG or business name').fill('Demo owner ' + unique());
  await field(page, 'Contact phone').fill('9800000021');
  await field(page, 'Locality').fill('Koramangala');
  await field(page, 'Property proof reference').fill('TEST-ONLY-1234');
  await button(page, 'Submit for verification').click();
  await expect(page.getByText('Verification in review', { exact: true })).toBeVisible();
  await expect(page.getByText('TEST-ONLY-1234')).toHaveCount(0);
  await button(page, 'Portal menu').click();
  await button(page, 'Sign out').click();
  await expect(page.getByTestId('sign-in-screen')).toBeVisible();
  await field(page, 'Email').fill(email);
  await button(page, 'Forgot password? Get a code by email').click();
  await button(page, 'Send reset code').click();
  await expect(field(page, '6-digit reset code')).toBeVisible();
  await field(page, '6-digit reset code').fill(await code(page, email));
  await field(page, 'New password').fill('UpdatedOwner458!');
  await button(page, 'Update password and sign in').click();
  await expect(page.getByTestId('owner-screen')).toBeVisible();
  await expect(page).toHaveURL(hosts.priya + '/owner');
});

test('guest locality search, no results, filters, gallery and sign-in return', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, 'Koramangala')).toBeVisible();
  await expect(field(page, 'Area or locality')).toHaveCount(0);
  await button(page, 'Locality All areas').click();
  await field(page, 'Locality').fill('Unknown locality');
  await field(page, 'Locality').press('Enter');
  await button(page, 'Search PGs').click();
  await expect(page.getByText('No PGs listed in Unknown locality yet')).toBeVisible();
  await button(page, 'Remove area Unknown locality').click();
  await button(page, 'Filters').click();
  await page.getByRole('radio', { name: 'Girls', exact: true }).click();
  await button(page, 'Under ₹10,000').click();
  await button(page, 'Hide filters').click();
  await expect(page.getByText('1 PG found')).toBeVisible();
  await page.getByRole('button').filter({ hasText: 'Sunrise PG for Women' }).click();
  await button(page, 'Show photo 2 of 2').click();
  await button(page, 'Save this PG').click();
  await expect(page).toHaveURL(/sign-in.*next=/);
  await field(page, 'Email').fill('tenant@findnearpg.test');
  await field(page, 'Password').fill('TenantDemo123!');
  await button(page, 'Sign in').click();
  await expect(page.getByTestId('listing-screen').last()).toBeVisible();
  await expect(page).toHaveURL(new RegExp(seedId + '$'));
});

test('empty inventory offers a wider search without a map', async ({ page }) => {
  await page.route('**/api/search?*', route => route.fulfill({
    json: { items: [], zones: [], truncated: false, page: 1, pageSize: 10, total: 0, hasMore: false },
  }));
  await page.route('**/api/cities*', route => route.fulfill({ json: { items: [] } }));
  await page.goto('/');
  await expect(page.getByText('No listings in Bengaluru yet')).toBeVisible();
  await expect(page.getByText('Featured PGs')).toHaveCount(0);
  await page.setViewportSize({ width: 1536, height: 1214 });
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Bookings', exact: true }))
    .toHaveAttribute('href', '/bookings');
  await expect(page.locator('#mobile-apps')).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Own a PG?', { exact: true })).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'Search all cities').click();
  await expect(page.getByText('No listings yet', { exact: true })).toBeVisible();
  await expect(button(page, 'Near me')).toBeVisible();
  await expect(button(page, 'Map')).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(button(page, 'Explore map')).toHaveCount(0);
});

test('search components support keyboard selection and keep the chosen filters', async ({ page }) => {
  await page.goto('/');
  const budget = page.getByRole('button', { name: 'Any budget', exact: true }).first();
  await budget.focus();
  await page.keyboard.press('Enter');
  await expect(budget).toHaveAttribute('aria-expanded', 'true');
  await button(page, 'Up to ₹10,000').press('Space');
  await button(page, 'Everyone').press('Enter');
  await button(page, 'Girls').press('Space');
  await button(page, 'Search PGs').press('Enter');
  await expect(page.getByText('1 PG found')).toBeVisible();
  await button(page, 'Filters').click();
  await expect(page.getByRole('radio', { name: 'Girls', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(button(page, 'Under ₹10,000')).toHaveAttribute('aria-pressed', 'true');
});

test('failed web sign out remains visible until the session is revoked', async ({ page, context }) => {
  await login(page, 'tenant');
  await context.setOffline(true);
  try {
    await button(page, 'Sign out').click();
    await expect(page.getByText('Sign out failed')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await button(page, 'Sign out').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  expect((await context.cookies()).find((c) => c.name === 'fnpg_tenant')).toBeUndefined();
});

test('signup, code verification, restore, profile and password recovery', async ({ page }) => {
  const email = unique() + '@example.test';
  await page.goto('/auth/sign-up');
  await button(page, 'Create account').click();
  await expect(page.getByText('Tell us your name')).toBeVisible();
  await field(page, 'Full name').fill('Test Renter');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill('RoomExample741!');
  await button(page, 'Create account').click();
  await expect(page).toHaveURL(/verify/);
  await field(page, '6-digit code').fill(await code(page, email));
  await button(page, 'Confirm email').click();
  await expect(page.getByText('Test Renter')).toBeVisible();
  await page.reload();
  await button(page, 'Edit profile').click();
  await field(page, 'Full name').fill('Renter Updated');
  await button(page, 'Save profile').click();
  await expect(page.getByText('Renter Updated')).toBeVisible();
  await button(page, 'Sign out').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.goto('/auth/recover');
  await field(page, 'Email').fill(email);
  await button(page, 'Send reset code').click();
  await expect(field(page, '6-digit reset code')).toBeVisible();
  await field(page, '6-digit reset code').fill(await code(page, email));
  await field(page, 'New password').fill('UpdatedRoom458!');
  await button(page, 'Update password and sign in').click();
  await expect(page.getByText('Renter Updated')).toBeVisible();
});

test('owner sections, filters and editing at desktop and phone widths', async ({ page }, testInfo) => {
  const size = (width: number) => page.setViewportSize({ width, height: 850 });
  const visit = (name: string) => page.getByRole('link', { name }).click();
  const capture = async (name: string) => {
    for (const width of [1366, 390, 320]) {
      await size(width);
      const main = page.getByRole('main').locator('.op-page');
      await expect(main).toBeVisible();
      expect.soft(await main.evaluate(el => el.scrollWidth - el.clientWidth), name + ' at ' + width).toBeLessThanOrEqual(1);
      if (width !== 320) await page.screenshot({ path: testInfo.outputPath(name + '-' + width + '.png') });
    }
    await size(1366);
  };
  await size(1366);
  await login(page, 'priya');
  await expect(button(page, 'New listing')).toBeVisible();
  await capture('overview');
  await visit('My listings');
  const search = field(page, 'Search by name or locality');
  await search.fill('Koramangala');
  await expect(button(page, 'Edit listing')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit listing', exact: true })).toHaveCount(1);
  await search.fill('no such property');
  await button(page, 'Clear filters').click();
  await capture('listings');
  await search.fill('Koramangala');
  await button(page, 'Edit listing').click();
  await expect(field(page, 'Beds free now')).toBeVisible();
  await capture('editor');
  await button(page, 'Property details').click();
  await field(page, 'Title').fill('Unsubmitted change');
  await page.getByRole('button', { name: /^Photos \(/ }).click();
  await expect(button(page, 'Add photo')).toBeVisible();
  await capture('photos');
  await button(page, 'Property details').click();
  await expect(field(page, 'Title')).toHaveValue('Unsubmitted change');
  const [preview] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('link', { name: /Preview saved listing/ }).click(),
  ]);
  await expect(preview.getByRole('heading', { name: 'Listing preview' })).toBeVisible();
  await expect(preview.getByText('Sunrise PG for Women, Koramangala 5th Block', { exact: true })).toBeVisible();
  await expect(button(preview, 'Call owner')).toHaveCount(0);
  await expect(preview.getByRole('radio')).toHaveCount(0);
  await preview.close();
  await expect(field(page, 'Title')).toHaveValue('Unsubmitted change');
  await visit('Reviews');
  await page.getByRole('button', { name: /^1\s*star,/ }).click();
  await expect(page.getByText('No matching reviews')).toBeVisible();
  await button(page, 'Clear filters').click();
  await capture('reviews');
  await visit('Verification');
  await expect(button(page, 'Edit details')).toBeVisible();
  await capture('verification');
  await button(page, 'Edit details').click();
  await expect(field(page, 'PG or business name')).toHaveValue('Sunrise Stays');
  await button(page, 'Cancel').click();
  await visit('Plans');
  await expect(page.getByText('Current plan')).toBeVisible();
  await capture('plans');
  await button(page, 'Contact support').click();
  await button(page, 'How do I update available beds?').click();
  await expect(field(page, 'Email we reply to')).toHaveValue('priya@findnearpg.test');
  await capture('support');
  await visit('Account');
  await expect(button(page, 'Edit profile')).toBeVisible();
  await capture('account');
  await button(page, 'Edit profile').click();
  await button(page, 'Cancel').click();
  await button(page, 'Delete account').scrollIntoViewIfNeeded();
  await expect(button(page, 'Delete account')).toBeInViewport();
  await visit('Notifications');
  await page.getByRole('button', { name: /^Unread \(/ }).click();
  await capture('notifications');
  await visit('My listings');
  await button(page, 'New listing').click();
  await expect(field(page, 'Listing title')).toBeVisible();
  await capture('create');
  await button(page, 'Save and submit for review').click();
  await expect(field(page, 'Listing title')).toBeFocused();
});

test('owner can inspect a returned listing and reconsider a visit decline', async ({ page }, testInfo) => {
  await login(page, 'priya', 'arjun');
  await expect(button(page, 'Accept visit')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('arjun.png') });
  await button(page, 'Review changes').click();
  await expect(page.getByRole('button', { name: /^Needs changes/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Edit listing' })).toHaveCount(1);
  await button(page, 'Portal menu').click();
  await page.getByRole('link', { name: 'Visit requests' }).click();
  await field(page, 'Search by renter or PG').fill('Nest');
  await button(page, 'Decline').click();
  await page.getByLabel('Note to renter (optional)').fill('Another time?');
  await page.screenshot({ path: testInfo.outputPath('decline.png') });
  await button(page, 'Cancel').click();
  await expect(button(page, 'Accept visit')).toBeVisible();
  await button(page, 'Portal menu').click();
  await page.getByRole('link', { name: 'My listings' }).click();
  await field(page, 'Search by name or locality').fill('BTM');
  await expect(page.getByText(/Photos do not match the address/)).toBeVisible();
  await expect(button(page, 'Submit for review')).toBeVisible();
});

test('owner upload, moderation preview, approval, shortlist, visit, completion and review', async ({
  page,
  browser,
  baseURL,
}) => {
  const title = 'Test residency ' + unique();
  await login(page, 'priya');
  await button(page, 'New listing').click();
  for (const [label, value] of Object.entries({
    'Listing title': title,
    Description: 'A test room with a desk and good light for reading.',
    Address: '20 Sample Road, Bengaluru',
    Locality: title,
    'Monthly rent ₹': '9000',
    'Deposit ₹': '9000',
    'Total beds': '3',
    'Beds free now': '2',
  }))
    await field(page, label).fill(value);
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choose photos').click();
  await (await chooser).setFiles('apps/api/db/seed-assets/single-room.jpg');
  await expect(page.getByText('1/6')).toBeVisible();
  await button(page, 'Save and submit for review').click();
  await expect(page.getByText('Listing sent for review')).toBeVisible();
  const admin = await browser.newPage({ baseURL, viewport: { width: 1280, height: 900 } });
  await login(admin, 'admin');
  const row = admin.getByText(title, { exact: true }).locator('../../..');
  await row.getByRole('button', { name: 'Preview listing' }).click();
  await expect(admin.getByText(title, { exact: true }).last()).toBeVisible();
  await expect(admin.getByTestId('listing-screen')).toBeVisible();
  const listing = new URL(admin.url()).pathname;
  await admin.goto(hosts.admin + '/admin');
  await row.getByRole('button', { name: 'Approve listing' }).click();
  await expect(admin.getByText(/approved and published/)).toBeVisible();
  await admin.close();
  const renter = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  await login(renter, 'tenant');
  await renter.goto(listing);
  await button(renter, 'Save this PG').click();
  await expect(button(renter, 'Saved to shortlist')).toBeVisible();
  await button(renter, 'Tomorrow').click();
  await field(renter, 'Message to the owner').fill(title);
  await renter.getByRole('checkbox').click();
  await button(renter, 'Send visit request').click();
  await expect(renter.getByText('Visit request sent')).toBeVisible();
  await renter.goto('/bookings');
  const requestCard = renter.getByText(title, { exact: true }).first().locator('../../..');
  await requestCard.getByRole('button', { name: 'Change visit date' }).click();
  await requestCard.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/ }).first().click();
  await button(renter, 'Accept terms and request new date').click();
  await expect(renter.getByText(/owner still needs to confirm the new visit/)).toBeVisible();
  await page.goto(hosts.priya + '/owner');
  const visit = page.locator('.op-visit').filter({ hasText: title }).first();
  await visit.getByLabel('Note to renter (optional)').fill('Meet me at reception.');
  await visit.getByRole('button', { name: 'Accept visit', exact: true }).click();
  await expect(page.getByText(/Visit confirmed for/)).toBeVisible();
  await button(page, 'Mark visit complete').click();
  await expect(page.getByText(/Visit marked complete/)).toBeVisible();
  await renter.goto('/bookings');
  await expect(renter.getByText('Meet me at reception.').first()).toBeVisible();
  await button(renter, 'Write a review').click();
  await field(renter, 'Your review').fill('The room has good light and a writing desk.');
  await button(renter, 'Publish review').click();
  await expect(renter.getByText(/Review published/).first()).toBeVisible();
  await renter.goto('/saved');
  await button(renter, 'Remove from saved, ' + title).click();
  await expect(renter.getByText(/Removed from your shortlist/)).toBeVisible();
  await renter.goto('/notifications');
  await button(renter, 'Mark all as read').click();
  await expect(renter.getByText(/all read/)).toBeVisible();
  const moderator = await browser.newPage({ baseURL, viewport: { width: 1280, height: 900 } });
  await login(moderator, 'admin');
  await button(moderator, 'Manage renter reviews').click();
  const review = moderator.getByText('The room has good light and a writing desk.', { exact: false }).first();
  await expect(review).toContainText('published');
  const reviewCard = review.locator('..');
  await expect(reviewCard).toContainText(title);
  await reviewCard.getByRole('button', { name: 'Hide review', exact: true }).click();
  await button(moderator, 'Confirm privacy concern').click();
  await expect(moderator.getByText('Review hidden from public listings.')).toBeVisible();
  await expect(review).toContainText('hidden');
  await reviewCard.getByRole('button', { name: 'Restore review', exact: true }).click();
  await button(moderator, 'Confirm moderation reviewed').click();
  await expect(moderator.getByText('Review published again.')).toBeVisible();
  await expect(review).toContainText('published');
  await button(moderator, 'Manage active sessions').click();
  await moderator.getByRole('button', { name: 'End session', exact: true }).first().click();
  await button(moderator, 'Confirm account request').click();
  await expect(moderator.getByText('Session ended.')).toBeVisible();
  const revoked = await renter.request.get('/api/auth/me', { headers: { 'x-findnearpg-client': 'web' } });
  expect(revoked.status()).toBe(401);
  await moderator.close();
  await renter.close();
});

test('support FAQ, real receipt and admin closure', async ({ page }) => {
  await page.goto('/support');
  await button(page, 'Is asking for a visit free?').click();
  await expect(page.getByText(/Yes. Searching/)).toBeVisible();
  await button(page, 'Send message').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Enter a valid email address' })).toBeVisible();
  await field(page, 'Email we reply to').fill(unique() + '@example.test');
  const message = 'Please check support request ' + unique();
  await field(page, 'What happened?').fill(message);
  await button(page, 'Send message').click();
  await expect(page.getByText(/Support request .* received/)).toBeVisible();
  await login(page, 'admin');
  const ticket = page.getByText(message, { exact: true }).locator('..');
  await ticket.getByRole('button', { name: 'Close request' }).click();
  await expect(ticket.getByRole('button', { name: 'Reopen request' })).toBeVisible();
});

test('accessibility on discovery, search and sign in', async ({ page }) => {
  for (const url of ['/', '/search', '/auth/sign-in']) {
    await page.goto(url, { waitUntil: 'networkidle' });
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect.soft(report.violations.map((v) => [url, v.id, v.nodes[0]?.html.slice(0, 130)])).toEqual([]);
  }
});

test('sign-in tab order and role actions with enlarged web text', async ({ page }) => {
  await page.goto('/auth/sign-in');
  await field(page, 'Email').focus();
  await page.keyboard.press('Tab');
  await expect(field(page, 'Password')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Show password')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field(page, 'Password')).toHaveJSProperty('type', 'text');
  await expect(field(page, 'Password')).toHaveJSProperty('spellcheck', false);
  await expect(button(page, 'Hide password')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field(page, 'Password')).toHaveJSProperty('type', 'password');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Sign in')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Show password')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(field(page, 'Password')).toBeFocused();

  for (const [role, name] of [
    ['tenant', /^Saved PGs/],
    ['priya', /^New listing$/],
    ['admin', /^All requests$/],
  ] as const) {
    await login(page, role);
    const action = page.getByRole('button', { name }).first();
    await expect(action).toBeVisible();
    // Simulate enlarged text in the browser without changing the viewport.
    await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .filter((el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim()))
        .map((el) => ({ el, size: parseFloat(getComputedStyle(el).fontSize) }));
      for (const { el, size } of labels) {
        el.style.fontSize = size * 2 + 'px';
        el.style.lineHeight = '1.3';
      }
    });
    await action.focus();
    await expect(action).toBeFocused();
    await expect(action).toBeInViewport();
    expect(await action.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1 &&
        el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
    }), role).toBe(true);
    await page.keyboard.press('Tab');
    await expect(action).not.toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(action).toBeFocused();
  }
});

test('account actions keep their visible text in accessible names', async ({ page }) => {
  const checkAccount = async () => {
    await page.goto('/account', { waitUntil: 'networkidle' });
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(report.violations.map((violation) => violation.id)).toEqual([]);
    await expect(
      page.getByRole('button', { name: /Help and support.*Common questions, contact form, policies/ }),
    ).toBeVisible();
  };
  await checkAccount();
  await login(page, 'tenant');
  await checkAccount();
  await expect(
    page.getByRole('button', { name: /Saved PGs.*Compare saved rooms/ }),
  ).toBeVisible();
});

test('renter account actions adapt to screen width and keep deletion guarded', async ({ page }) => {
  await login(page, 'tenant');
  const profile = button(page, 'Edit profile');
  const activity = page.getByRole('heading', { name: 'My activity' });
  for (const width of [320, 768, 1302]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(profile).toBeInViewport();
    await expect(activity).toBeInViewport();
    await expect.poll(async () => {
      const edit = await profile.boundingBox();
      const group = await activity.boundingBox();
      if (!edit || !group) return false;
      return width < 768 ? group.y >= edit.y + edit.height : group.x >= edit.x + edit.width;
    }).toBe(true);
  }
  const policies = button(page, 'Rental policies');
  await policies.press('Enter');
  await expect(policies).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/Rents shown are monthly/)).toBeVisible();
  await policies.press('Space');
  await expect(policies).toHaveAttribute('aria-expanded', 'false');
  await button(page, 'Delete my account').click();
  await expect(button(page, 'Permanently delete account')).toBeDisabled();
  await button(page, 'Keep account').click();
  await expect(button(page, 'Permanently delete account')).toHaveCount(0);
});

test('account deletion can be requested from the standalone web page', async ({ page }) => {
  const email = unique() + '@example.test';
  await page.goto('/auth/sign-up');
  await button(page, 'Create account').click();
  await field(page, 'Full name').fill('Deletion Test Tenant');
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill('RoomExample741!');
  await button(page, 'Create account').click();
  await expect(page).toHaveURL(/verify/);
  await field(page, '6-digit code').fill(await code(page, email));
  await button(page, 'Confirm email').click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto('/account-deletion');
  await field(page, 'Current password').fill('RoomExample741!');
  await field(page, 'Type DELETE MY ACCOUNT to confirm').fill('DELETE MY ACCOUNT');
  await button(page, 'Permanently delete account').click();
  await expect(page.getByText('Account deletion complete')).toBeVisible();
  await expect(page.getByText(/Contact details and associated files are removed/)).toBeVisible();
});

test('responsive screens at narrow, phone, tablet, landscape and desktop widths', async ({ page }) => {
  test.setTimeout(180000);
  const widths = [320, 390, 768, 932, 1440];
  const visit = async (paths: string[], origin = hosts.tenant) => {
    for (const path of paths) {
      await page.goto(origin + path, { waitUntil: 'networkidle' });
      await expect(page.locator('body')).not.toHaveText('');
      await expect(
        page.getByText(/could not load|could not be opened|something went wrong/i),
      ).toHaveCount(0);
      for (const width of widths) {
        await page.setViewportSize({ width, height: width === 932 ? 430 : 874 });
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        const spills = await page.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              'input,textarea,button,a[href],[role=button],[role=link],[role=tab],[role=radio],img',
            ),
          )
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.left < -2 || r.right > innerWidth + 2);
            })
            .map((el) => el.getAttribute('aria-label') || el.textContent?.slice(0, 50)),
        );
        expect.soft(spills, path + ' at ' + width + 'px').toEqual([]);
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), path + ' document width')
          .toBeLessThanOrEqual(width);
      }
    }
  };
  await visit([
    '/',
    '/search',
    '/listing/' + seedId,
    '/saved',
    '/bookings',
    '/account',
    '/auth/sign-in',
    '/auth/sign-up',
    '/auth/verify?email=qa%40example.test',
    '/auth/recover',
    '/legal/privacy',
    '/legal/terms',
    '/support',
    '/account-deletion',
    '/missing-page',
  ]);
  await login(page, 'tenant');
  await visit(['/saved', '/account', '/bookings', '/notifications', '/listing/' + seedId]);
  await login(page, 'priya');
  await visit([
    '/owner',
    '/owner/create',
    '/owner/verification',
    '/owner/plan',
    '/owner/listing/' + seedId,
  ], hosts.priya);
  await login(page, 'admin');
  await visit(['/admin'], hosts.admin);
});

test('Room shortcuts and vacancy filters work across screen sizes', async ({ page }) => {
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/');
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await expect(button(page, '2-sharing')).toBeVisible();
    expect(await fits()).toBe(true);
    const search = (available: boolean) => page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === '/api/search' && url.searchParams.get('sharing') === '2' &&
        url.searchParams.has('available') === available && response.ok();
    });
    await Promise.all([search(false), button(page, '2-sharing').click()]);
    await button(page, 'Filters').click();
    await Promise.all([search(true), button(page, 'Beds available').click()]);
    await expect(button(page, 'Beds available')).toHaveAttribute('aria-pressed', 'true');
    expect(await fits()).toBe(true);
    await button(page, 'Clear filters').first().click();
    await expect(button(page, 'Beds available')).toHaveAttribute('aria-pressed', 'false');
  }
});

test('Saved search restores meal, amenity and room choices after reload', async ({ page }) => {
  await page.goto('/');
  await button(page, '2-sharing').click();
  await button(page, 'Filters').click();
  await button(page, 'Veg only').click();
  await button(page, 'WiFi').click();
  await button(page, 'Geyser').click();
  await button(page, 'Hide filters').click();
  await expect(page.getByText('2 PGs found')).toBeVisible();
  await button(page, 'Save search on this device').click();
  await expect(button(page, 'Remove saved search')).toBeVisible();
  await page.goto('/');
  await button(page, 'Run search').click();
  await expect(page.getByText(/Veg only.*Geyser.*WiFi.*2-sharing/).last()).toBeVisible();
  await button(page, 'Remove saved search').click();
  await expect(button(page, 'Save search on this device')).toBeVisible();
  await page.getByRole('button').filter({ hasText: 'Sunrise PG for Women' }).last().click();
  await expect(page.getByRole('radio', { name: /Double sharing/ }).last()).toHaveAttribute('aria-checked', 'true');
  await expect(button(page, 'When can I visit?')).toBeVisible();
  await button(page, 'More PGs in Koramangala').click();
  await expect(page.getByText(/Koramangala.*Beds available/).last()).toBeVisible();
});

test('shortlist checks finish before changes and failed reads can be retried', async ({ page }) => {
  await login(page, 'tenant');
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  page.on('request', request => {
    if (request.url().includes('/api/me/shortlist') && request.method() !== 'GET') writes++;
  });
  await page.route('**/api/me/shortlist', async route => {
    await pending;
    await route.abort('failed');
  }, { times: 1 });
  await page.goto('/listing/' + seedId);
  try {
    await expect(button(page, 'Checking shortlist…')).toBeDisabled();
  } finally {
    release();
  }
  await button(page, 'Retry shortlist check').click();
  await expect(page.getByRole('button', { name: /^(Save this PG|Saved to shortlist)$/ })).toBeEnabled();
  expect(writes).toBe(0);
});

test('Renter can compare two saved PGs and return to the listing', async ({ page }) => {
  await login(page, 'tenant');
  await page.goto('/listing/' + seedId);
  await expect(page.getByTestId('listing-screen')).toBeVisible();
  const save = button(page, 'Save this PG');
  const saved = button(page, 'Saved to shortlist');
  await expect(save.or(saved).first()).toBeVisible();
  if (await save.isVisible()) await save.click();
  await expect(saved).toBeVisible();
  await page.goto('/saved');
  await button(page, 'Compare saved PGs').click();
  await button(page, 'Sunrise PG for Women, Koramangala 5th Block').click();
  await button(page, 'Boys PG near Electronic City Phase 1').click();
  await expect(page.getByText('Monthly rent from', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, 'View Sunrise PG for Women, Koramangala 5th Block').click();
  await expect(page.getByTestId('listing-screen').last()).toBeVisible();
  await button(page, 'Saved to shortlist').click();
  await expect(button(page, 'Save this PG')).toBeVisible();
});

test('Recently viewed PGs can be reopened and cleared without signing in', async ({ page }) => {
  await page.goto('/listing/' + seedId);
  await expect(button(page, 'Save this PG')).toBeVisible();
  const home = () => button(page, 'Go back').click();
  await home();
  await expect(page.getByText('Recently viewed', { exact: true })).toBeVisible();
  await button(page, 'Sunrise PG for Women, Koramangala 5th Block · Koramangala').click();
  await expect(page.getByTestId('listing-screen').last()).toBeVisible();
  await home();
  await button(page, 'Clear history').click();
  await expect(page.getByText('Recently viewed', { exact: true })).toHaveCount(0);
});

test('website location suggests a locality privately and waits for confirmation', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'], { origin: hosts.tenant });
  await context.setGeolocation({ latitude: 12.93204, longitude: 77.6227, accuracy: 35 });
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url() + (request.postData() ?? '')));
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.goto('/');
  await expect(button(page, 'Koramangala')).toBeVisible();
  const picker = page.getByRole('button', { name: /^City / });
  await picker.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Choose city' });
  await expect(dialog.getByLabel('City', { exact: true })).toBeFocused();
  expect(requests.some(url => url.includes('india-places-'))).toBe(false);
  await button(page, 'Use current location').click();
  await expect(dialog.getByText(/Near Koramangala, Bengaluru/)).toBeVisible();
  await expect(dialog.getByLabel('City', { exact: true })).toHaveValue('');
  await button(page, 'Use Koramangala, Bengaluru').click();
  await expect(dialog).toBeHidden();
  await expect(button(page, 'Locality Koramangala')).toBeVisible();
  await button(page, 'Search PGs').click();
  await expect(page.getByText('1 PG found')).toBeVisible();
  await expect(button(page, 'Locality Koramangala')).toBeVisible();
  await button(page, 'Locality Koramangala').click();
  await expect(page.getByText('Recent locations')).toBeVisible();
  await page.keyboard.press('Escape');
  await picker.click();
  await context.setGeolocation({ latitude: 51.5, longitude: -0.1, accuracy: 30 });
  await button(page, 'Use current location').click();
  await expect(dialog.getByText(/No listed city found nearby/)).toBeVisible();
  await expect(dialog).toBeVisible();
  await button(page, 'All cities').click();
  await expect(picker).toHaveAccessibleName('City All cities');
  await expect(page.getByText(/\d+ PGs found/)).toBeVisible();
  expect(requests.some(url => /12\.93204|77\.6227/.test(url))).toBe(false);
});

test('website location picker recovers from denial and failed lookups', async ({ page, context }) => {
  await context.grantPermissions([], { origin: hosts.tenant });
  await page.goto('/search');
  await expect(page.getByText(/\d+ PGs found/)).toBeVisible();
  const trigger = page.getByRole('button', { name: /^Locality / });
  await page.route('**/api/locations?*', route => route.abort('internetdisconnected'), { times: 1 });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Areas in Bengaluru' });
  await expect(dialog.getByText(/Could not load localities/)).toBeVisible();
  await dialog.getByText('Retry').click();
  await expect(dialog.getByText('HSR Layout')).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'City Bengaluru').click();
  await button(page, 'Use current location').click();
  await expect(page.getByText(/Location access is off/)).toBeVisible();
  await page.keyboard.press('Escape');
  await trigger.click();
  await field(page, 'Locality').fill('NoSuchLocality');
  await expect(dialog.getByText(/No matching localities/)).toBeVisible();
  await field(page, 'Locality').fill('HSR');
  await dialog.getByText('HSR Layout').click();
  await expect(trigger).toHaveAccessibleName('Locality HSR Layout');
  await expect(page.getByText('1 PG found')).toBeVisible();
  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('renter footer fits narrow and wide screens and routes to help and policies', async ({ page }) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer).toHaveCount(1);
  await expect(footer.getByRole('link', { name: 'Open owner portal' })).toHaveAttribute('href', hosts.priya + '/');
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 820 });
    await footer.scrollIntoViewIfNeeded();
    await expect.poll(() => footer.locator('a').evaluateAll(links =>
      links.every(link => {
        const box = link.getBoundingClientRect();
        return box.height >= 44 && box.left >= 0 && box.right <= innerWidth;
      }),
    )).toBe(true);
  }
  for (const [name, path] of [['Help and support', '/support'], ['Privacy policy', '/legal/privacy'],
    ['Terms of use', '/legal/terms'], ['Browse PGs', '/search']] as const) {
    await footer.getByRole('link', { name }).click();
    await expect(page).toHaveURL(hosts.tenant + path);
    await expect(footer).toHaveCount(1);
  }
});

test('renter mobile menu works by keyboard and direct links go to the correct pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/support');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(nav.getByRole('link', { name: 'Home' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(nav).toBeHidden();
  await menu.click();
  await nav.getByRole('link', { name: 'Search' }).click();
  await expect(page.getByTestId('search-screen')).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('link', { name: 'FindNearPG home', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.goto('/missing-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Return to homepage' }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
});

test('area autocomplete supports bookmarks and locality recovery', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 860 });
  await page.goto('/search');
  await expect(page.getByRole('button', { name: /^Locality / })).toHaveCount(1);
  await expect(field(page, 'Area or locality')).toHaveCount(0);
  await button(page, 'Locality All areas').click();
  const area = field(page, 'Locality');
  await area.fill('HSR');
  await button(page, 'Search HSR Layout, Bengaluru').press('Enter');
  await expect(button(page, 'Locality HSR Layout')).toBeVisible();
  await expect(page.getByText('1 PG found', { exact: true })).toBeVisible();
  await button(page, 'Save search on this device').click();
  await expect(button(page, 'Remove saved search')).toBeVisible();
  await page.getByRole('button', { name: /^Locality / }).click();
  await field(page, 'Locality').fill('T Dasarahalli');
  await expect(button(page, 'Agraha Dasarahalli')).toBeVisible();
  const browse = button(page, 'All areas in Bengaluru');
  await expect(browse).toBeVisible();
  for (const width of [1366, 768, 360]) {
    await page.setViewportSize({ width, height: 740 });
    const dialog = page.getByRole('dialog');
    await expect(browse).toBeInViewport();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await browse.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('nearby sends an approximate grid cell, supports radius changes and clears on area selection', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'], { origin: hosts.tenant });
  await context.setGeolocation({ latitude: 12.91001, longitude: 77.64002, accuracy: 20 });
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url() + (request.postData() ?? '')));
  await page.goto('/search');
  await button(page, 'Near me').click();
  await expect(button(page, '3 km')).toBeVisible();
  await expect.poll(() => requests.some(url => /cell=88[0-9a-f]{13}&radius=3/.test(url))).toBe(true);
  await button(page, '5 km').click();
  await expect.poll(() => requests.some(url => url.includes('radius=5'))).toBe(true);
  await button(page, 'Locality Near me').click();
  await field(page, 'Locality').fill('HSR');
  await button(page, 'Search HSR Layout, Bengaluru').click();
  await expect(button(page, 'Clear distance')).toHaveCount(0);
  expect(requests.some(url => /12\.91001|77\.64002/.test(url))).toBe(false);
});

test('owner can capture a pin and review it before saving', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'], { origin: hosts.priya });
  await context.setGeolocation({ latitude: 12.91001, longitude: 77.64002, accuracy: 20 });
  await login(page, 'priya');
  await page.goto(hosts.priya + '/owner/create');
  await button(page, 'Use GPS at this property').click();
  await expect(page.getByText(/Pin captured within/)).toBeVisible();
  await expect(button(page, 'Check pin on OpenStreetMap')).toBeVisible();
});

test('city availability separates unserved cities from empty localities', async ({ page, context }) => {
  const citySearch = await page.request.get('/api/search', { params: { city: 'Bengaluru', pageSize: 1 } });
  expect(citySearch.ok()).toBe(true);
  const { total } = await citySearch.json();
  expect(total).toBeGreaterThan(0);
  await context.grantPermissions(['geolocation'], { origin: hosts.tenant });
  await context.setGeolocation({ latitude: 13.0878, longitude: 80.2785, accuracy: 20 });
  await page.goto('/');
  await button(page, 'City Bengaluru').click();
  await field(page, 'City').fill('Hyderabad');
  await field(page, 'City').press('Enter');
  await expect(page.getByText('Coming soon to Hyderabad')).toBeVisible();
  await expect(page.getByText('Featured PGs')).toHaveCount(0);
  await button(page, 'City Hyderabad').click();
  await button(page, 'Use current location').click();
  await button(page, 'Use Chennai').click();
  await expect(page.getByText('Coming soon to Chennai')).toBeVisible();
  await button(page, 'Explore Bengaluru').click();
  await button(page, 'Locality All areas').click();
  await field(page, 'Locality').fill('T Dasarahalli');
  await field(page, 'Locality').press('Enter');
  await expect(button(page, 'Remove area T Dasarahalli')).toBeVisible();
  await expect(page.getByText('No PGs listed in T Dasarahalli yet')).toBeVisible();
  await button(page, 'Remove area T Dasarahalli').click();
  await expect(page.getByText(`${total} PG${total === 1 ? '' : 's'} found`, { exact: true })).toBeVisible();
  await button(page, 'Near me').click();
  await expect(page.getByText('Coming soon to Chennai')).toBeVisible();
});
