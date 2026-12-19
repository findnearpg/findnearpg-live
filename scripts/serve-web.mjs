#!/usr/bin/env node
/**
 * Serves the Expo web export and proxies /api to the local Fastify API, so the
 * app and its data share one origin (no CORS, no localhost URLs in the browser).
 *
 * `npm run dev` builds the export if it is missing, starts the API when it is
 * not already running, then serves dist/ on PORT (default 3000).
 */
import { createServer, request as httpRequest } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { portalPage, publicPages, webPortals } from '../packages/shared/src/web-portals.mjs';
import { discovery, notFoundPage, portalHead } from './portal-pages.mjs';
import { publicShell } from '../packages/shared/src/public-shell.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const mobileDir = path.join(root, 'apps', 'mobile');
const hosted = ['staging', 'production'].includes(process.env.APP_ENV);
if (process.argv.includes('--supabase') && !hosted && process.env.SUPABASE_PREVIEW_ENV) {
  if (!path.isAbsolute(process.env.SUPABASE_PREVIEW_ENV)) throw new Error('Use an absolute preview environment path');
  process.loadEnvFile(process.env.SUPABASE_PREVIEW_ENV);
}
for (const name of hosted ? [] : ['.env.local', '.env']) {
  const file = path.join(root, name);
  if (existsSync(file)) process.loadEnvFile(file);
}
const explicitDatabase = process.env.DATABASE_URL || process.env.APP_DATABASE_URL;
const supabasePreview = process.argv.includes('--supabase') || Boolean(process.env.LOCAL_SUPABASE_PROJECT_REF);
if (supabasePreview) {
  const ref = process.env.LOCAL_SUPABASE_PROJECT_REF ?? '';
  const matches = [process.env.DATABASE_URL, process.env.APP_DATABASE_URL].every(value =>
    value && URL.canParse(value) && new URL(value).hostname === 'db.' + ref + '.supabase.co');
  if (!/^[a-z]{20}$/.test(ref) || !matches || process.env.APP_ENV !== 'local' ||
      (process.env.WEB_HOST ?? '127.0.0.1') !== '127.0.0.1') {
    throw new Error('Check the Supabase preview profile and loopback host.');
  }
}
const qaExport = process.env.LOCAL_WEB_EXPORT_DIR;
if (qaExport && (process.env.APP_ENV !== 'local' || !path.isAbsolute(qaExport))) {
  throw new Error('LOCAL_WEB_EXPORT_DIR requires an absolute export path and APP_ENV=local');
}
const distDir = qaExport || path.join(mobileDir, 'dist');
if (!['local', 'staging', 'production'].includes(process.env.APP_ENV)) {
  throw new Error('Set APP_ENV for this web server.');
}

function npmCliArgs(args) {
  if (!process.env.npm_execpath) {
    throw new Error('Run this server with `npm run dev` so npm can resolve workspace commands.');
  }
  return [process.env.npm_execpath, ...args];
}

const PORT = Number(process.env.PORT ?? 3000);
const API_PORT = Number(process.env.API_PORT ?? 4000);
const sites = webPortals(process.env.APP_ENV === 'local', PORT, process.env.WEB_DOMAIN);
const only = process.env.WEB_PORTAL;
const production = process.env.APP_ENV === 'production';
if (only && !['tenant', 'owner', 'admin'].includes(only)) throw new Error('Invalid WEB_PORTAL');

const MIME = {
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function buildWeb() {
  console.log('[web] building Expo web export…');
  const env = { ...process.env, EXPO_PUBLIC_API_URL: '' };
  for (const key of [
    'DATABASE_URL',
    'APP_DATABASE_URL',
    'LOCAL_POSTGRES_DIR',
    'TEST_DATABASE_URL',
    'TEST_APP_DATABASE_URL',
    'AUTH_SECRET',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'SMTP_URL',
    'EMAIL_USER',
    'EMAIL_PASSWORD',
    'MAIL_FROM',
    'EXPO_ACCESS_TOKEN',
    'PUSH_DEVICE_DIR',
  ]) {
    delete env[key];
  }
  const result = spawnSync(
    process.execPath,
    npmCliArgs(['run', 'web:build', '--workspace=@findnearpg/mobile']),
    {
      cwd: root,
      stdio: 'inherit',
      env,
    },
  );
  if (result.status !== 0) {
    console.error('[web] expo export failed');
    process.exit(result.status ?? 1);
  }
}

// Opt in only for a dedicated development cluster. Never initialize or migrate it here.
function startLocalPostgres() {
  const dir = process.env.LOCAL_POSTGRES_DIR;
  if (!dir || process.env.APP_ENV !== 'local' || (explicitDatabase && process.env.E2E_DISPOSABLE === '1')) return;
  const urls = [process.env.DATABASE_URL, process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL];
  const isLocal = (url) => URL.canParse(url) &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
  if (!urls.every(isLocal)) return;
  if (!path.isAbsolute(dir) || !existsSync(path.join(dir, 'data', 'PG_VERSION'))) {
    throw new Error('LOCAL_POSTGRES_DIR must point to an initialized local PostgreSQL installation.');
  }

  const ctl = path.join(dir, 'bin', process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  const run = (...args) => spawnSync(ctl, ['-D', 'data', ...args], {
    cwd: dir, stdio: 'ignore', windowsHide: true,
  }).status;
  const status = run('status');
  if (status === 0) return;
  if (status !== 3) throw new Error('Could not check PostgreSQL. Check LOCAL_POSTGRES_DIR and bin/pg_ctl.');
  console.log('[db] starting local PostgreSQL…');
  if (run('-l', 'dev.log', '-w', 'start') !== 0) {
    throw new Error('Local PostgreSQL failed to start. Check dev.log in LOCAL_POSTGRES_DIR.');
  }
  process.once('exit', () => run('-m', 'fast', '-w', 'stop'));
}

function apiIsUp() {
  return new Promise((resolve) => {
    const req = httpRequest(
      // The first health check opens a TLS connection and verifies the database role.
      { host: '127.0.0.1', port: API_PORT, path: '/api/health', method: 'GET', timeout: 15_000 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

async function ensureApi() {
  if (await apiIsUp()) {
    if (supabasePreview || process.env.E2E_DISPOSABLE === '1') {
      throw new Error('The isolated preview requires its own API port. Stop the existing API first.');
    }
    console.log(`[api] already running on ${API_PORT}`);
    return null;
  }
  startLocalPostgres();
  console.log(`[api] starting on ${API_PORT}…`);
  const child = spawn(process.execPath, npmCliArgs(['run', 'start', '--workspace=@findnearpg/api']), {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, API_PORT: String(API_PORT) },
  });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline && child.exitCode === null) {
    if (await apiIsUp()) return child;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  child.kill();
  throw new Error('Local API failed its health check. Check PostgreSQL and API configuration.');
}

async function serveFile(req, res, filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const encoded =
    extension === '.js' &&
    /(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers['accept-encoding'] ?? '') &&
    existsSync(filePath + '.br');
  const source = encoded ? filePath + '.br' : filePath;
  const info = await stat(source);
  if (extension === '.js') res.setHeader('Vary', 'Accept-Encoding');
  if (encoded) res.setHeader('Content-Encoding', 'br');
  const headers = {
    'content-type': MIME[extension] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control':
      extension === '.html'
        ? 'no-cache'
        : /[a-f\d]{32}\.[a-z0-9]+$/.test(filePath)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600',
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  createReadStream(source)
    .on('error', () => res.destroy())
    .pipe(res);
}

function sendText(req, res, status, type, body) {
  res.writeHead(status, {
    'Content-Type': type + '; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': res.getHeader('Cache-Control') ?? 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// The hint selects only a known loopback portal. Its sign-in page checks the
// original tab state and Fastify verifies the signature and PKCE before login.
function localGoogleReturn(params) {
  const state = params.get('state');
  const hint = /^\d{13}\.[A-Za-z0-9_-]{43}\.(owner|admin|loopback)$/.exec(state ?? '')?.[1];
  if (!hint || params.getAll('state').length !== 1) return;
  const host = hint === 'loopback' ? '127.0.0.1' : hint + '.localhost';
  const target = sites.get(host + ':' + PORT);
  if (!target) return;
  const callback = new URL('/auth/sign-in', target.origin);
  callback.searchParams.set('state', state);
  const code = params.get('code');
  if (params.has('error')) callback.searchParams.set('error', 'cancelled');
  else if (code && code.length <= 2048 && params.getAll('code').length === 1) callback.searchParams.set('code', code);
  else return;
  return callback.href;
}

async function handleStatic(req, res, site, nonce) {
  const { role, origin } = site;
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let decoded;
  let url;
  try {
    url = new URL(req.url ?? '/', 'http://localhost');
    decoded = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Invalid path');
    return;
  }
  if (decoded.includes('\\') || decoded.includes(':') || decoded.includes('\0') || decoded.split('/').includes('..')) {
    res.writeHead(400).end('Invalid path');
    return;
  }
  const candidate = path.normalize(path.join(distDir, decoded));
  const relative = path.relative(distDir, candidate);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (decoded.startsWith('/downloads/') || /\.apk$/i.test(decoded)) {
    return sendText(req, res, 404, 'text/plain', 'Download not found');
  }
  const asset = decoded.startsWith('/_expo/') || decoded.startsWith('/assets/') || decoded === '/favicon.ico';
  if (asset && !/\.html?$/i.test(decoded) && existsSync(candidate)) {
    const info = await stat(candidate);
    if (info.isFile()) {
      await serveFile(req, res, candidate);
      return;
    }
  }
  if (asset) {
    res.writeHead(404).end('Missing asset');
    return;
  }
  const route = decoded.replace(/\/+$/, '') || '/';
  if (route.startsWith('/auth/')) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (process.env.APP_ENV === 'local' && route === '/auth/sign-in' && origin === 'http://localhost:' + PORT) {
      const location = localGoogleReturn(url.searchParams);
      if (location) return res.writeHead(303, { location, 'X-Robots-Tag': 'noindex, nofollow' }).end();
    }
  }
  const resource = discovery(route, site, production);
  if (resource) return sendText(req, res, resource.status, resource.type, resource.body);
  if (!production || role !== 'tenant' || !publicPages.has(route) || (route === '/search' && !!url.search)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  if (!portalPage(role, route)) {
    if (['tenant', 'owner', 'admin'].some(other => portalPage(other, route))) {
      res.writeHead(302, { location: '/', 'cache-control': 'no-store' }).end();
    } else {
      sendText(req, res, 404, 'text/html', notFoundPage(role));
    }
    return;
  }
  const index = path.join(distDir, role === 'tenant' ? 'index.html' : role + '.html');
  if (!existsSync(index)) {
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Web build missing');
    return;
  }
  const html = publicShell(await readFile(index, 'utf8'), role, route, origin)
    .replace(/<script\b(?![^>]*\bnonce=)/gi, '<script nonce="' + nonce + '"')
    .replace('<html ', '<html data-indexing="' + (production && role === 'tenant' ? 'public' : 'off') + '" ')
    .replace(/<!--portal-meta-->[\s\S]*?<!--\/portal-meta-->/, () => portalHead(role, route, origin, production, url.searchParams.get('view'), url.search));
  return sendText(req, res, 200, 'text/html', html);
}

function proxyApi(req, res) {
  const headers = { ...req.headers };
  // Preserve the validated public Host. The browser cannot pick the portal via forwarding headers.
  delete headers['x-forwarded-host'];
  delete headers.forwarded;
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port: API_PORT,
      path: req.url,
      timeout: 30_000,
      method: req.method,
      headers,
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ error: 'FindNearPG is temporarily unavailable. Please try again shortly.' }));
  });
  req.pipe(upstream);
}

if (['index', 'owner', 'admin'].some(name => !existsSync(path.join(distDir, name + '.html')))) {
  if (process.env.APP_ENV !== 'local') throw new Error('Run npm run web:build before starting the web server.');
  buildWeb();
}


// Hosted deployments run the API separately. The static server needs no server secrets.
const apiChild = process.env.APP_ENV === 'local' ? await ensureApi() : null;

const server = createServer((req, res) => {
  const site = sites.get(req.headers.host?.toLowerCase());
  if (!site || (only && site.role !== only)) {
    res.writeHead(421).end('Unknown site');
    return;
  }
  if (site.role !== 'tenant') res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const nonce = randomBytes(18).toString('base64');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com *.google.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' blob: data: https://*.googleapis.com *.google.com https://*.gstatic.com; frame-src https://www.google.com; worker-src blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'`,
  );
  const pathname = req.url?.split('?')[0] || '/';
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    proxyApi(req, res);
    return;
  }
  handleStatic(req, res, site, nonce).catch((error) => {
    console.error('[web] static error', error);
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end('Server error');
  });
});

server.listen(PORT, process.env.WEB_HOST ?? '127.0.0.1', () => {
  for (const site of sites.values()) {
    if (!only || only === site.role) console.log(`[web] ${site.role}  ${site.origin}`);
  }
});

const shutdown = () => {
  server.close();
  apiChild?.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
