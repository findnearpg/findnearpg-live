import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).last();
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true }).last();
const unique = () => randomUUID().slice(0, 8);
const errors = new WeakMap<Page, string[]>();
const seedId = 'aaaaaaa1-0000-4000-8000-000000000001';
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

async function login(p: Page, name: 'tenant' | 'priya' | 'admin') {
  await p.goto('/auth/sign-in');
  await field(p, 'Email').fill(name + '@findnearpg.test');
  await field(p, 'Password').fill(
    { tenant: 'Tenant', priya: 'Owner', admin: 'Admin' }[name] + 'Demo123!',
  );
  await button(p, 'Sign in').click();
  await expect(p).toHaveURL(
    new RegExp('/' + { tenant: 'account', priya: 'owner', admin: 'admin' }[name] + '$'),
  );
  const cookies = await p.context().cookies();
  expect(cookies.find((c) => c.name === 'fnpg_session')?.httpOnly).toBe(true);
}

async function code(page: Page, email: string) {
  const sink = await page.request.get('/api/dev/outbox', { params: { to: email } });
  return (await sink.json()).items[0].body.match(/\d{6}/)[0];
}

test('guest locality search, no results, filters, gallery and sign-in return', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, 'Koramangala')).toBeVisible();
  await field(page, 'Area or locality').fill('Unknown locality');
  await field(page, 'Area or locality').press('Enter');
  await expect(page.getByText('No PGs match those filters')).toBeVisible();
  await button(page, 'Clear filters').click();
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
  expect((await context.cookies()).find((c) => c.name === 'fnpg_session')).toBeUndefined();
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
  const listing = admin.url();
  await admin.goto('/admin');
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
  await page.goto('/owner');
  await page.getByRole('button', { name: 'Accept visit', exact: true }).first().click();
  await expect(page.getByText(/Visit confirmed for/)).toBeVisible();
  await button(page, 'Mark visit complete').click();
  await expect(page.getByText(/Visit marked complete/)).toBeVisible();
  await renter.goto('/bookings');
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
  await renter.close();
});

test('support FAQ, real receipt and admin closure', async ({ page }) => {
  await page.goto('/support');
  await button(page, 'Is asking for a visit free?').click();
  await expect(page.getByText(/Yes. Searching/)).toBeVisible();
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
  await expect(button(page, 'Sign in')).toBeFocused();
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
    page.getByRole('button', { name: /Saved PGs.*Your shortlist, stored on your account/ }),
  ).toBeVisible();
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
  const visit = async (paths: string[]) => {
    for (const path of paths) {
      await page.goto(path, { waitUntil: 'networkidle' });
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
              'input,textarea,[role=button],[role=link],[role=tab],[role=radio],img',
            ),
          )
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.left < -2 || r.right > innerWidth + 2);
            })
            .map((el) => el.getAttribute('aria-label') || el.textContent?.slice(0, 50)),
        );
        expect.soft(spills, path + ' at ' + width + 'px').toEqual([]);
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
  ]);
  await login(page, 'admin');
  await visit(['/admin']);
});
