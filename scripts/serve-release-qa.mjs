// Local-only adapter for measuring the actual site Worker against an exported build.
// Fixture data comes from a separate loopback API; this never contacts a hosted API.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { handleSiteRequest } from '../apps/site-edge/src/index.ts';

const [directory, portValue, apiValue] = process.argv.slice(2);
const port = Number(portValue);
const api = new URL(apiValue);
if (!directory || !Number.isInteger(port) || port < 1024 || port > 65535 ||
    api.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(api.hostname)) {
  throw new Error('Usage: node scripts/serve-release-qa.mjs export-directory port http://127.0.0.1:api-port');
}
const root = path.resolve(directory);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const bindings = {
  SITE_ROLE: 'tenant', WEB_DOMAIN: 'release-qa.invalid', INDEXING_ENABLED: 'true',
  API: { async fetch(request) {
    const url = new URL(request.url);
    const upstream = new URL(api);
    upstream.pathname = url.pathname;
    upstream.search = url.search;
    return fetch(upstream, { signal: request.signal, redirect: 'error' });
  } },
  ASSETS: { async fetch(request) {
    const url = new URL(request.url);
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) && file !== root) return new Response(null, { status: 404 });
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const headers = { 'content-type': types[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': /[a-f0-9]{32}\./.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache' };
      return new Response(request.method === 'HEAD' ? null : await readFile(file), { headers });
    } catch { return new Response(null, { status: 404 }); }
  } },
};
const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  try {
    const response = await handleSiteRequest(new Request('https://www.release-qa.invalid' + req.url,
      { method: req.method, headers: req.headers }), bindings);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(500).end('QA adapter failed'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Loopback release QA: http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
