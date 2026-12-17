import assert from 'node:assert/strict';
import test from 'node:test';
import { publicPages, portalPage, webPortals } from '../packages/shared/src/web-portals.mjs';
import { discovery, renterHead, portalHead } from './portal-pages.mjs';
import { publicShell } from '../packages/shared/src/public-shell.mjs';
import { terms, privacy } from '../packages/shared/src/policies.mjs';
import { hasGuestSearch, hasPublishedInventory, previewExcluded } from './release-checks.mjs';

test('hosted search smoke check requires rendered results or a valid empty state', () => {
  const form = '<form action="/search" method="get"></form><h1>PGs in Bengaluru</h1><div class="catalogue-grid">';
  const link = '<a href="/listing/aaaaaaa1-0000-4000-8000-000000000001">View PG</a>';
  assert.ok(hasGuestSearch(form + link));
  assert.ok(hasGuestSearch(form + 'No matching PGs.'));
  for (const fragment of [form, form + 'Temporarily unavailable', form + link + 'Demo listing',
    '<script id="initial-search"></script>', form + link + '<script id="initial-search"></script>']) {
    assert.equal(hasGuestSearch(fragment), false);
  }
});

test('only guest discovery gets the compact image and can reach the full application', () => {
  const html = '<html><head><style data-app-only>.private{}</style><link rel="preload" as="image" imagesrcset="/assets/a.webp 640w, /assets/b.webp 1320w" imagesizes="100vw"></head><div id="root"></div><script src="/_expo/static/js/web/entry.js" defer></script></html>';
  const page = publicShell(html, 'tenant', '/', renter.origin, true);
  assert.doesNotMatch(page, /_expo|\.private/);
  assert.match(page, /<source media="\(max-width: 480px\)" srcset="\/assets\/a.webp"/);
  assert.match(page, /discovery\.js/);
  assert.match(page, /name="interactive" value="filters"/);
  assert.match(publicShell(html, 'tenant', '/', renter.origin), /_expo/);
  assert.match(publicShell(html, 'tenant', '/support', renter.origin, true), /interactive=contact/);
  assert.match(publicShell(html, 'tenant', '/account-deletion', renter.origin, true), /next=%2Faccount-deletion/);
});

test('public legal pages carry all current policy sections even before JavaScript runs', () => {
  for (const [route, policy] of [['/legal/terms', terms], ['/legal/privacy', privacy]]) {
    const template = '<div id="root"></div><script src="/_expo/static/js/web/entry.js" defer></script>';
    const page = publicShell(template, 'tenant', route, renter.origin);
    assert.doesNotMatch(page, /_expo/);
    assert.match(page, /href="\/bookings">Visit requests/);
    assert.match(publicShell(template, 'tenant', '/account-deletion', renter.origin), /_expo/);
    assert.match(publicShell(template, 'tenant', '/support', renter.origin), /_expo/);
    assert.ok(page.includes(policy.updated));
    for (const { title } of policy.sections) assert.ok(page.includes('<h2>' + title + '</h2>'));
  }
});

test('release checks reject empty, demo or private inventory and indexable preview responses', () => {
  const row = { id: 'fixture', status: 'approved', isDemo: false, moderationNote: null, minRent: 1 };
  const eligible = patch => hasPublishedInventory({ total: 1, items: [{ ...row, ...patch }] });
  assert.equal(eligible({}), true);
  assert.equal(hasPublishedInventory({ total: 0, items: [] }), false);
  assert.equal(eligible({ isDemo: true }), false);
  assert.equal(eligible({ status: 'pending' }), false);
  assert.equal(eligible({ moderationNote: 'internal' }), false);
  assert.equal(previewExcluded(new Headers({ 'x-robots-tag': 'noindex, nofollow' })), true);
  assert.equal(previewExcluded(new Headers({ 'x-robots-tag': 'index, follow' })), false);
  assert.equal(previewExcluded(new Headers()), false);
});

const sites = webPortals(false, 3000, 'rooms.example');
const renter = sites.get('www.rooms.example');

test('only the production renter host lists public canonical pages', () => {
  for (const site of sites.values()) {
    for (const production of [true, false]) {
      const robots = discovery('/robots.txt', site, production);
      const map = discovery('/sitemap.xml', site, production);
      if (site.role !== 'tenant' || !production) {
        assert.match(robots.body, /Disallow: \/\n/);
        assert.equal(map.status, 404);
        continue;
      }
      assert.match(robots.body, /Sitemap: https:\/\/www\.rooms\.example\/sitemap\.xml/);
      assert.equal(map.status, 200);
      for (const path of publicPages.keys()) {
        assert.ok(portalPage('tenant', path));
        assert.ok(map.body.includes('<loc>' + site.origin + path + '</loc>'));
        const head = renterHead(path, site.origin, true);
        assert.ok(head.includes('rel="canonical" href="' + site.origin + path + '"'));
        assert.ok(head.includes('content="index,follow"'));
        assert.ok(head.includes('property="og:description"'));
      }
    }
  }
});

test('private pages never publish account data or a canonical link', () => {
  for (const path of ['/account', '/notifications', '/auth/verify', '/saved', '/bookings', '/auth/sign-in?email=private']) {
    const head = renterHead(path, renter.origin, true);
    assert.match(head, /noindex,nofollow/);
    assert.doesNotMatch(head, /canonical|email=|private/);
    assert.ok(!discovery('/sitemap.xml', renter, true).body.includes(path + '</loc>'));
  }
  assert.match(renterHead('/', renter.origin, false), /noindex,nofollow/);
});

test('filtered search metadata is accurate, escaped and excluded from indexing', () => {
  const head = portalHead('tenant', '/search', renter.origin, true, null, '?city=Pune&area=%3Cscript%3E');
  assert.match(head, /Search PGs in &lt;script&gt;, Pune/);
  assert.match(head, /noindex,nofollow/);
  assert.doesNotMatch(head, /rel="canonical"|<script>/);
});

test('public HTML provides real discovery navigation and a responsive skyline before JavaScript', () => {
  const html = '<link rel="preload" as="image" imagesrcset="/assets/a.webp 640w, /assets/b.webp 1320w" imagesizes="100vw"><div id="root"></div>';
  const rendered = publicShell(html, 'tenant', '/', renter.origin);
  assert.match(rendered, /<h1[^>]*>Find your PG in/);
  assert.match(rendered, /action="\/search"/);
  assert.match(rendered, /href="https:\/\/owner.rooms.example\/auth\/sign-up"/);
  assert.equal((rendered.match(/<img class="skyline"/g) || []).length, 1);
  assert.match(rendered, /fetchpriority="high"/);
  const phone = publicShell(html, 'tenant', '/', renter.origin, true);
  assert.match(publicShell('<head></head>' + html, 'tenant', '/', renter.origin, true), /font-display:swap;unicode-range/);
  assert.equal(phone.split('/assets/discovery/bengaluru-640.avif').length, 3);
  assert.match(phone, /<source media="\(max-width: 480px\)" srcset="\/assets\/a.webp">/);
  assert.ok(phone.indexOf('interactive=library') < phone.indexOf('id="featured"'));
  assert.doesNotMatch(publicShell(html, 'tenant', '/search', renter.origin), /preload/);
  assert.equal(publicShell(html, 'admin', '/', renter.origin), html);
});

test('public information pages include readable summaries before JavaScript without revealing account data', () => {
  const html = '<div id="root"></div>';
  for (const path of ['/support', '/legal/privacy', '/legal/terms', '/account-deletion']) {
    const rendered = publicShell(html, 'tenant', path, renter.origin);
    assert.ok(rendered.includes('<h1>' + publicPages.get(path).title + '</h1>'));
    if (path === '/support') {
      const template = '<head><style data-app-only>application</style></head>' + html;
      const guest = publicShell(template, 'tenant', path, renter.origin, true);
      assert.match(guest, /discovery\/Inter_700Bold.woff2/);
      assert.doesNotMatch(guest, /data-app-only/);
      assert.match(guest, /interactive=contact/);
      assert.match(publicShell(template, 'tenant', path, renter.origin), /data-app-only/);
    }
    assert.ok(rendered.includes('href="/search"'));
    assert.equal(publicShell(html, 'owner', path, renter.origin), html);
  }
  assert.equal(publicShell(html, 'tenant', '/account', renter.origin), html);
});
