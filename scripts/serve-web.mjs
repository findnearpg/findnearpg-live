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
const apiDir = path.join(root, 'apps', 'api');
const distDir = path.join(mobileDir, 'dist');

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
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function buildWeb() {
  console.log('[web] building Expo web export…');
  const result = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist'], {
    cwd: mobileDir,
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_API_URL: '' },
  });
  if (result.status !== 0) {
    console.error('[web] expo export failed');
    process.exit(result.status ?? 1);
  }
}

function apiIsUp() {
  return new Promise((resolve) => {
    const req = httpRequest(
      { host: '127.0.0.1', port: API_PORT, path: '/api/health', method: 'GET', timeout: 800 },
      (res) => {
        res.resume();
        resolve(true);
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
  const child = spawn('npx', ['tsx', 'src/server.ts'], {
    cwd: apiDir,
    stdio: 'inherit',
    env: { ...process.env, API_PORT: String(API_PORT) },
  });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return child;
}

async function serveFile(res, filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const info = await stat(filePath);
  res.writeHead(200, {
    'content-type': MIME[extension] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control': extension === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  createReadStream(filePath).pipe(res);
}

async function handleStatic(req, res) {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const decoded = decodeURIComponent(url.pathname);
  const candidate = path.normalize(path.join(distDir, decoded));
  if (!candidate.startsWith(distDir)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (existsSync(candidate)) {
    const info = await stat(candidate);
    if (info.isFile()) {
      if (candidate.endsWith('.js') && req.method === 'HEAD') {
        res.writeHead(200).end();
        return;
      }
      await serveFile(res, candidate);
      return;
    }
  }
  const index = path.join(distDir, 'index.html');
  if (!existsSync(index)) {
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Web build missing');
    return;
  }
  await serveFile(res, index);
}

function proxyApi(req, res) {
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port: API_PORT,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `127.0.0.1:${API_PORT}` },
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );
  upstream.on('error', () => {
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
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    proxyApi(req, res);
    return;
  }
  handleStatic(req, res).catch((error) => {
    console.error('[web] static error', error);
    res.writeHead(500).end('Server error');
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[web] FindNearPG on http://localhost:${PORT} (API proxied at /api)`);
});

const shutdown = () => {
  server.close();
  apiChild?.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
