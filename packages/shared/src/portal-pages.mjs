import { publicPages } from './web-portals.mjs';
import { publicAnswers } from './public-answers.mjs';

const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const previewOrigin = origin => {
  if (!origin) return false;
  const hostname = new URL(origin).hostname.toLowerCase();
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
};

const workspacePages = {
  owner: ['Owner portal', 'Manage FindNearPG listings, room availability, verification and renter visit requests.'],
  admin: ['Administration', 'Review FindNearPG listings and owner verifications, and manage support requests.'],
};
const otherPages = new Map([
  ['/account', ['My account', 'Manage your FindNearPG profile, preferences and account settings.']],
  ['/saved', ['Saved PGs', 'Review and compare PG rooms on your FindNearPG shortlist.']],
  ['/bookings', ['My visit bookings', 'Track your PG visit requests and review completed visits.']],
  ['/notifications', ['Notifications', 'Read FindNearPG updates about your account and activity.']],
  ['/auth/sign-in', ['Sign in', 'Sign in to your FindNearPG account.']],
  ['/auth/sign-up', ['Create an account', 'Create and verify a FindNearPG account.']],
  ['/auth/recover', ['Reset password', 'Reset the password for your FindNearPG account.']],
  ['/auth/verify', ['Verify your email', 'Confirm your FindNearPG account with the code sent to your email.']],
  ['/owner/create', ['Create a listing', 'Add a PG property, room options and photos for review.']],
  ['/owner/verification', ['Owner verification', 'Manage verification and business contact details for your FindNearPG listings.']],
  ['/owner/plan', ['Owner plans', 'Review FindNearPG listing plans and your current plan.']],
]);

const workspaceViews = new Map([
  ['/owner:listings', ['My listings', 'Manage your FindNearPG properties and room availability.']],
  ['/owner:visits', ['Visit requests', 'Respond to renters and track property visits.']],
  ['/owner:reviews', ['PG reviews', 'Read reviews from renters who visited your FindNearPG properties.']],
  ['/admin:owners', ['Owner verification queue', 'Review business verification submissions from PG owners.']],
  ['/admin:reviews', ['Listing review queue', 'Review new and updated FindNearPG listings.']],
  ['/admin:published', ['Published listings', 'Review currently published FindNearPG listings.']],
  ['/admin:support', ['Support requests', 'Review and resolve FindNearPG support requests.']],
  ['/admin:history', ['Decision history', 'Review FindNearPG moderation decisions.']],
]);

export function pageMetadata(role, path, view, search = '') {
  if (role === 'tenant' && path === '/search') {
    const query = new URLSearchParams(search);
    const city = query.has('city') ? query.get('city').trim().slice(0, 60) : 'Bengaluru';
    const area = (query.get('area') || '').trim().slice(0, 80);
    const place = [area, city].filter(Boolean).join(', ') || 'all cities';
    return { title: 'Search PGs in ' + place + ' | FindNearPG',
      description: 'Compare PG rooms in ' + place + ' by monthly rent, sharing, amenities and availability. Request a visit with the owner.' };
  }
  const publicPage = publicPages.get(path);
  const workspace = workspacePages[role];
  const section = path === '/' + role && typeof view === 'string' ? workspaceViews.get(path + ':' + view) : null;
  const page = section ?? (path === '/' && workspace ? workspace
    : publicPage ? [publicPage.title, publicPage.description]
      : path.startsWith('/owner/listing/') ? ['Edit PG listing', 'Update your PG listing, photos, rooms and availability.']
        : path.startsWith('/listing/') ? ['PG listing details', 'Check room options, photos and amenities for this FindNearPG listing.']
          : otherPages.get(path) ?? workspace ?? ['Renter portal', 'Compare PG rooms and arrange property visits with FindNearPG.']);
  const portalName = role === 'owner' ? 'FindNearPG Owners' : role === 'admin' ? 'FindNearPG Admin' : 'FindNearPG';
  return { title: page[0] + ' | ' + portalName, description: page[1] };
}

export function listingMetadata(listing) {
  const place = listing.area + ', ' + listing.city;
  return {
    title: (listing.isDemo ? 'Demo · ' : '') + listing.title + ' in ' + place + ' | FindNearPG',
    description: 'PG in ' + place + ' from ₹' + listing.minRent.toLocaleString('en-IN') +
      ' per month. ' + (listing.availableBeds ? listing.availableBeds + ' beds listed as available.' : 'Currently full.') +
      ' Compare room options and check availability with the owner.',
  };
}

export function portalHead(role, path, origin, production, view, search = '', listing) {
  const detail = role === 'tenant' && listing?.status === 'approved' && path === '/listing/' + listing.id ? listing : null;
  const indexable = production && !previewOrigin(origin) && role === 'tenant' &&
    (detail ? detail.isDemo === false && !search : publicPages.has(path) && !(path === '/search' && search));
  const canonical = indexable && origin ? origin + path : null;
  const cover = canonical && detail && detail.photos?.[0];
  const sharePhoto = cover && cover.url?.startsWith('/files/' + detail.id + '/') &&
    /^\/files\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|jpeg|webp|png)$/.test(cover.url);
  const page = detail ? listingMetadata(detail) : pageMetadata(role, path, view, search);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  return [
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta name="robots" content="' + (indexable ? 'index,follow' : 'noindex,nofollow') + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    origin && '<meta property="og:url" content="' + (canonical || origin + '/') + '">',
    origin && '<meta property="og:image" content="' + origin +
      (sharePhoto ? '/api' + cover.url + '?w=960&amp;f=jpeg' : '/assets/findnearpg.png') + '">',
    origin && '<meta property="og:image:alt" content="' +
      (sharePhoto ? escapeHtml(cover.alt || detail.title) : 'FindNearPG logo') + '">',
    canonical && '<link rel="canonical" href="' + canonical + '">',
    canonical && detail && '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [['Home', '/'], ['Search PGs', '/search'], [detail.title, path]].map(([name, url], i) =>
        ({ '@type': 'ListItem', position: i + 1, name, item: origin + url })),
    }).replaceAll('<', '\\u003c') + '</script>',
    indexable && path === '/' && '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: publicAnswers.map(({ question, answer }) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    }).replaceAll('<', '\\u003c') + '</script>',
  ].filter(Boolean).join('\n    ');
}

export function renterHead(path, origin, production) {
  return portalHead('tenant', path, origin, production);
}

export function notFoundPage(role) {
  const home = role === 'tenant' ? '/' : '/' + role;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <meta name="description" content="Return to your FindNearPG portal to continue.">
  <link rel="icon" href="/favicon.ico">
  <title>Page not found | FindNearPG</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;background:#fff6eb;color:#202321;font:1rem/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
    main{max-width:36rem;margin:auto;padding:clamp(2rem,10vw,6rem) 1rem}
    a{color:#983315;display:inline-flex;align-items:center;gap:.5rem;min-height:44px}
    a:focus-visible{outline:2px solid currentColor;outline-offset:4px}
    img{width:2rem;height:2rem}
  </style>
</head>
<body>
  <main>
    <a href="${home}"><img src="/assets/findnearpg.png" alt="">FindNearPG</a>
    <h1>Page not found</h1>
    <p>The address may have changed. Return to the homepage to continue.</p>
    <a href="${home}">Return to homepage</a>
    ${role === 'tenant' ? '<a href="/search">Browse PGs</a>' : ''}
  </main>
</body>
</html>`;
}

// The origin comes only from webPortals(), never from forwarding headers.
export function discovery(path, site, production) {
  const listed = site.role === 'tenant' && production && !previewOrigin(site.origin);
  if (path === '/robots.txt') {
    const rules = listed ? 'Disallow: /api/\nSitemap: ' + site.origin + '/sitemap.xml' : 'Disallow: /';
    return { status: 200, type: 'text/plain', body: 'User-agent: *\n' + rules + '\n' };
  }
  if (path === '/sitemap.xml') {
    if (!listed) return { status: 404, type: 'text/plain', body: 'Not found' };
    const entries = [...publicPages.keys()].map(route =>
      '  <url><loc>' + escapeHtml(site.origin + route) + '</loc></url>');
    return {
      status: 200, type: 'application/xml',
      body: ['<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...entries, '</urlset>'].join('\n'),
    };
  }
  return null;
}
