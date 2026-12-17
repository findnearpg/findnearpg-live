import { mkdir } from 'node:fs/promises';
import { buildApp } from './app.js';
import { config } from './config.js';
import { createNodePhotoServices } from './node-photo-services.js';
import { adminQuery, closePool, verifyDatabaseBoundaries } from './db.js';
import { cleanupRateLimitBuckets } from './rate-limit-store.js';
import { retryPendingAccountDeletions } from './account-deletion.js';
import { DatabaseGateError } from './database-security.js';

// Complete the mandatory gate before initializing the server or background jobs.
try {
  await verifyDatabaseBoundaries();
} catch (error) {
  const reason = error instanceof DatabaseGateError
    ? [...new Set(error.findings.map(f => f.category))].join(',')
    : 'unavailable';
  console.error('[database-security] startup blocked', reason);
  process.exit(1);
}
await mkdir(config.uploadDir, { recursive: true });
const services = createNodePhotoServices(config.uploadDir);
const app = buildApp(services);

const rateLimitCleanup = setInterval(() => {
  void cleanupRateLimitBuckets().catch((error: Error) => {
    console.error('[rate-limit] shared bucket cleanup failed', error.name);
  });
}, 10 * 60 * 1000).unref();
const accountDeletionWorker = setInterval(() => {
  void retryPendingAccountDeletions(services.photos).catch((error: Error) => {
    console.error('[account-deletion] cleanup retry failed', error.name);
  });
}, 60 * 1000).unref();

try {
  if (config.isProduction) {
    const demo = await adminQuery(`select 1 from properties where is_demo
      union all select 1 from app_users where lower(email) like '%@findnearpg.test' limit 1`);
    if (demo.length) throw new Error('Refusing to serve demo accounts or listings in production');
  }
  await app.listen({ port: config.port, host: process.env.API_HOST ?? (config.appEnv === 'local' ? '127.0.0.1' : '0.0.0.0') });
  console.log(`FindNearPG API listening on :${config.port} (${config.appEnv})`);
} catch (error) {
  console.error('Failed to start API', error instanceof Error ? error.name : 'unknown error');
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    clearInterval(rateLimitCleanup);
    clearInterval(accountDeletionWorker);
    await app.close();
    await closePool();
    process.exit(0);
  });
}
