// The API and the web server must agree on the exact public authority, including local ports.
export function webPortals(local, port, domain = 'findnearpg.com') {
  if (!local && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) {
    throw new Error('WEB_DOMAIN must be a bare DNS name');
  }
  const base = local ? 'localhost:' + port : domain;
  const protocol = local ? 'http://' : 'https://';
  const sites = new Map();
  for (const [role, prefix] of [['tenant', ''], ['owner', 'owner.'], ['admin', 'admin.']]) {
    const host = !local && role === 'tenant' ? 'www.' + base : prefix + base;
    sites.set(host, { role, origin: protocol + host });
  }
  if (local) sites.set('127.0.0.1:' + port, { role: 'tenant', origin: 'http://127.0.0.1:' + port });
  return sites;
}

// Only these pages may be opened directly or used as post-auth return destinations.
export function portalPage(role, path) {
  if (/^\/(?:auth\/(?:sign-in|recover)|legal\/(?:privacy|terms)|listing\/[\w-]+)?$/.test(path)) return true;
  if (role !== 'admin' && /^\/(?:auth\/(?:sign-up|verify)|support|account-deletion|notifications|account)$/.test(path)) return true;
  if (role === 'admin') return path === '/admin';
  if (role === 'owner') return /^\/owner(?:\/(?:create|verification|plan|listing\/[\w-]+))?$/.test(path);
  return /^\/(?:search|saved|bookings)$/.test(path);
}

// Only stable public pages have a canonical URL. Account data, filtered
// queries and listing previews must never be copied into a sitemap.
export const publicPages = new Map([
  ['/', {
    title: 'Paying guest rooms in Bengaluru',
    description: 'Find PG rooms in Bengaluru by locality, monthly rent and sharing option. Compare amenities, save rooms and request a visit.',
  }],
  ['/search', {
    title: 'Search Bengaluru PGs',
    description: 'Filter Bengaluru PGs by locality, budget and room type. Check amenities and availability before requesting a visit.',
  }],
  ['/legal/privacy', {
    title: 'Privacy policy',
    description: 'Learn how FindNearPG handles account, listing and visit information and how to manage your data.',
  }],
  ['/legal/terms', {
    title: 'Terms of use',
    description: 'Read the terms for using FindNearPG to list, discover and visit paying guest accommodation.',
  }],
  ['/support', {
    title: 'Help and support',
    description: 'Get help with your FindNearPG account, room search or visit request and contact the support team.',
  }],
  ['/account-deletion', {
    title: 'Request account deletion',
    description: 'Learn how to request deletion of your FindNearPG account and check what happens to your information.',
  }],
]);
