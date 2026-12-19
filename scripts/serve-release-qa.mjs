// Read-only public website checks against a separate loopback fixture.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { discovery, notFoundPage, portalHead } from '../packages/shared/src/portal-pages.mjs';
import { portalPage, publicPages } from '../packages/shared/src/web-portals.mjs';
import { publicShell } from '../packages/shared/src/public-shell.mjs';
import { catalogue, inventorySitemap } from './public-catalogue.mts';

const [directory, portValue, apiValue] = process.argv.slice(2);
const port = Number(portValue);
if (!directory || !Number.isInteger(port) || port < 1024 || port > 65535 || !apiValue) {
  throw new Error('Usage: node scripts/serve-release-qa.mjs export-directory port http://127.0.0.1:api-port');
}
const root = path.resolve(directory);
const api = new URL(apiValue);
if (process.env.E2E_DISPOSABLE !== '1' || api.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(api.hostname) || api.username || api.password) {
  throw new Error('Release QA requires E2E_DISPOSABLE=1 and a loopback HTTP API');
}

// Exercise public metadata without using a live hostname. All fetches stay on loopback.
const site = { role: 'tenant', origin: 'https://www.release-qa.invalid' };
const reader = {
  fetch(request) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) throw new Error('Expected an API path');
    return fetch(api.origin + url.pathname + url.search, {
      signal: request.signal, redirect: 'error', headers: { accept: 'application/json' },
    });
  },
};

async function renderPage(url, signal, nonce) {
  const request = new Request(url, { signal });
  const route = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  const childMap = /^\/listings-([1-9]\d{0,4})\.xml$/.exec(route);
  const resource = discovery(childMap || route === '/pages.xml' ? '/sitemap.xml' : route, site, true);
  if (resource) {
    const body = resource.type === 'application/xml'
      ? await inventorySitemap(reader, request, site.origin, Number(childMap?.[1] ?? 0), resource.body)
      : resource.body;
    return { status: body ? resource.status : 404, type: resource.type, body: body ?? 'Not found' };
  }
  const missing = { status: 404, body: notFoundPage(site.role), noIndex: true };
  if (!portalPage(site.role, route)) return missing;
  const content = await catalogue(reader, request, route);
  if (content?.status === 404) return missing;
  const status = content?.status ?? 200;
  const interactive = url.searchParams.has('interactive');
  const noIndex = status !== 200 || interactive || (content?.detail
    ? content.detail.isDemo || !!url.search
    : !publicPages.has(route) || (route === '/search' && (!!url.search || !content?.publicResults)));
  const guest = !interactive && !url.searchParams.has('cell') &&
    (['/', '/support', '/account-deletion'].includes(route) || content?.status === 200);
  const document = await readFile(path.join(root, 'index.html'), 'utf8');
  const initial = !guest && content?.initial
    ? '<script type="application/json" id="initial-search">' + content.initial + '</script>' : '';
  const body = publicShell(document, site.role, route, site.origin, guest)
    .replace(/<script\b(?![^>]*\bnonce=)/gi, '<script nonce="' + nonce + '"')
    .replace('<html ', '<html data-indexing="' + (noIndex ? 'off' : 'public') + '" ')
    .replace(/<!--portal-meta-->[\s\S]*?<!--\/portal-meta-->/, () =>
      portalHead(site.role, route, site.origin, !noIndex, url.searchParams.get('view'), url.search, content?.detail))
    .replace('<div id="root"></div>', () => '<div id="root">' + (content?.html ?? '') + '</div>' + initial);
  return { status, body, noIndex };
}

const types = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp',
  '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};
const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('referrer-policy', 'no-referrer');
  const nonce = randomBytes(18).toString('base64');
  res.setHeader('content-security-policy', `default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com *.google.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' blob: data: https://*.googleapis.com *.google.com https://*.gstatic.com; frame-src https://www.google.com; worker-src blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'`);
  try {
    const url = new URL(req.url, site.origin);
    if (url.origin !== site.origin) return res.writeHead(400).end();
    const route = decodeURIComponent(url.pathname);
    if (/[\\:\0]/.test(route) || route.split('/').includes('..')) return res.writeHead(400).end();
    if (url.pathname.startsWith('/api/')) {
      const response = await fetch(api.origin + url.pathname + url.search, {
        method: req.method, redirect: 'error', signal, headers: { accept: req.headers.accept ?? '*/*' },
      });
      res.setHeader('content-type', response.headers.get('content-type') ?? 'application/octet-stream');
      for (const name of ['cache-control', 'etag', 'vary']) {
        const value = response.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      res.setHeader('x-robots-tag', 'noindex, nofollow');
      return res.writeHead(response.status).end(req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
    }
    if (route.startsWith('/_expo/') || route.startsWith('/assets/') || route === '/favicon.ico') {
      const file = path.resolve(root, '.' + route);
      const type = types[path.extname(file)];
      if (!file.startsWith(root + path.sep) || !type) return res.writeHead(404).end();
      const bytes = await readFile(file, { signal });
      if (/[a-f0-9]{32}\./i.test(file)) res.setHeader('cache-control', 'public, max-age=31536000, immutable');
      res.setHeader('content-type', type);
      return res.writeHead(200).end(req.method === 'HEAD' ? undefined : bytes);
    }
    const page = await renderPage(url, signal, nonce);
    if (page.noIndex) res.setHeader('x-robots-tag', 'noindex, nofollow');
    if (page.status === 503) res.setHeader('retry-after', '30');
    res.setHeader('content-type', (page.type ?? 'text/html') + '; charset=utf-8');
    res.writeHead(page.status).end(req.method === 'HEAD' ? undefined : page.body);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (error instanceof URIError) return res.writeHead(400).end();
    if (error.code === 'ENOENT') return res.writeHead(404).end();
    res.writeHead(502).end('Release QA request failed');
  }
});

server.listen(port, '127.0.0.1', () => console.log('Loopback release QA on port ' + port));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
