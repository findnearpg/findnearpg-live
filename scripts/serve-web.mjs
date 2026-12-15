#!/usr/bin/env node
/**
 * Serves the Expo web export and proxies /api to the local Fastify API, so the
 * app and its data share one origin (no CORS, no localhost URLs in the browser).
 *
 * `npm run dev` builds the export if it is missing, starts the API when it is
 * not already running, then serves dist/ on PORT (default 3000).
 */
import { createServer, request as httpRequest } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const mobileDir = path.join(root, 'apps', 'mobile');
for (const name of ['.env.local', '.env']) {
  const file = path.join(root, name);
  if (existsSync(file)) process.loadEnvFile(file);
}
const distDir = path.join(mobileDir, 'dist');

function npmCliArgs(args) {
  if (!process.env.npm_execpath) {
    throw new Error('Run this server with `npm run dev` so npm can resolve workspace commands.');
  }
  return [process.env.npm_execpath, ...args];
}

const PORT = Number(process.env.PORT ?? 3000);
const API_PORT = Number(process.env.API_PORT ?? 4000);

const MIME = {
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
    'APP_DATABASE_PASSWORD',
    'SUPABASE_DB_PASSWORD',
    'TEST_DATABASE_URL',
    'TEST_APP_DATABASE_URL',
    'AUTH_SECRET',
    'SMTP_URL',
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
    console.log(`[api] already running on ${API_PORT}`);
    return null;
  }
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
  res.writeHead(200, {
    'content-type': MIME[extension] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control':
      extension === '.html'
        ? 'no-cache'
        : /[a-f\d]{32}\.[a-z0-9]+$/.test(filePath)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(source)
    .on('error', () => res.destroy())
    .pipe(res);
}

async function handleStatic(req, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Invalid path');
    return;
  }
  if (decoded.includes('\\') || decoded.includes(':') || decoded.includes('\0')) {
    res.writeHead(400).end('Invalid path');
    return;
  }
  if (decoded.startsWith('/downloads/') || /\.apk$/i.test(decoded)) {
    res.writeHead(404).end('Download not found');
    return;
  }
  const candidate = path.normalize(path.join(distDir, decoded));
  const relative = path.relative(distDir, candidate);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (existsSync(candidate)) {
    const info = await stat(candidate);
    if (info.isFile()) {
      await serveFile(req, res, candidate);
      return;
    }
  }
  if (decoded.startsWith('/_expo/') || decoded.startsWith('/assets/')) {
    res.writeHead(404).end('Missing asset');
    return;
  }
  const index = path.join(distDir, 'index.html');
  if (!existsSync(index)) {
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Web build missing');
    return;
  }
  await serveFile(req, res, index);
}

function proxyApi(req, res) {
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port: API_PORT,
      path: req.url,
      timeout: 30_000,
      method: req.method,
      headers: { ...req.headers, host: `127.0.0.1:${API_PORT}` },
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
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'The API is not reachable. Start it with npm run api.' }));
  });
  req.pipe(upstream);
}

if (!existsSync(path.join(distDir, 'index.html'))) {
  buildWeb();
}

const apiChild = await ensureApi();

const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  const pathname = req.url?.split('?')[0] || '/';
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    proxyApi(req, res);
    return;
  }
  handleStatic(req, res).catch((error) => {
    console.error('[web] static error', error);
    res.writeHead(500).end('Server error');
  });
});

server.listen(PORT, process.env.WEB_HOST ?? '127.0.0.1', () => {
  console.log(`[web] FindNearPG on http://localhost:${PORT} (API proxied at /api)`);
});

const shutdown = () => {
  server.close();
  apiChild?.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
