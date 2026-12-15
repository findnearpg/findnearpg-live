import assert from 'node:assert/strict';
import test from 'node:test';
import { publicPages, portalPage, webPortals } from '../packages/shared/src/web-portals.mjs';
import { discovery, renterHead } from './portal-pages.mjs';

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
