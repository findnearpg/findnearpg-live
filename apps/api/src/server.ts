import { buildApp } from './app.js';
import { config } from './config.js';
import { createNodePhotoServices } from './node-image-processing.js';
import { adminQuery, closePool, verifyDatabaseBoundaries } from './db.js';
import { cleanupRateLimitBuckets } from './rate-limit-store.js';
import { retryPendingAccountDeletions } from './account-deletion.js';
import { DatabaseGateError } from './database-security.js';
import type { PhotoStorage } from './photo-services.js';
import { localPhotoStorage } from './local-photo-storage.js';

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
async function photoStorageForServer(): Promise<PhotoStorage | undefined> {
  if (config.appEnv === 'local' && process.env.LOCAL_UPLOAD_DIR) {
    return localPhotoStorage(process.env.LOCAL_UPLOAD_DIR);
  }
  if (config.appEnv !== 'local' || process.env.E2E_DISPOSABLE !== '1') return undefined;
  const urls = [process.env.DATABASE_URL, process.env.APP_DATABASE_URL ?? process.env.DATABASE_URL];
  if (urls.some((value) => {
    if (!value || !URL.canParse(value)) return true;
    return !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(value).hostname);
  })) {
    throw new Error('E2E_DISPOSABLE requires loopback PostgreSQL databases');
  }
  const fixtures = await import('../test/support/photo-storage.js');
  return fixtures.createSeededPhotoStorage();
}

const services = createNodePhotoServices(await photoStorageForServer());
const app = buildApp(services);

const rateLimitCleanup = setInterval(() => {
  void cleanupRateLimitBuckets().catch((error: Error) => {
    console.error('[rate-limit] shared bucket cleanup failed', error.name);
  });
}, 10 * 60 * 1000).unref();
const accountDeletionWorker = services.photos.configured
  ? setInterval(() => {
    void retryPendingAccountDeletions(services.photos).catch((error: Error) => {
      console.error('[account-deletion] cleanup retry failed', error.name);
    });
  }, 60 * 1000).unref()
  : undefined;

try {
  if (config.isProduction || (config.appEnv === 'local' && !config.localDiagnostics)) {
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
    if (accountDeletionWorker) clearInterval(accountDeletionWorker);
    await app.close();
    await closePool();
    process.exit(0);
  });
}
