import { publicPages } from './web-portals.mjs';

const escapeHtml = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function renterHead(path, origin, production) {
  const page = publicPages.get(path);
  const canonical = production && page && origin ? origin + path : null;
  const title = page ? escapeHtml(page.title) + ' | FindNearPG' : 'FindNearPG | Renter portal';
  const description = page ? escapeHtml(page.description) : 'FindNearPG renter portal';
  return [
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta name="robots" content="' + (production && page ? 'index,follow' : 'noindex,nofollow') + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    origin && '<meta property="og:url" content="' + (canonical || origin + '/') + '">',
    origin && '<meta property="og:image" content="' + origin + '/assets/findnearpg.png">',
    origin && '<meta property="og:image:alt" content="FindNearPG logo">',
    canonical && '<link rel="canonical" href="' + canonical + '">',
  ].filter(Boolean).join('\n    ');
}

// The origin comes only from webPortals(), never from forwarding headers.
export function discovery(path, site, production) {
  const listed = site.role === 'tenant' && production;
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
