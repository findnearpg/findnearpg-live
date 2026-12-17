import { handleAsNodeRequest } from 'cloudflare:node';
import { env } from 'cloudflare:workers';
import { isIP } from 'node:net';
import process from 'node:process';
import { databaseGate } from './database-gate.js';

const HTTP_PORT = 8787;

interface HyperdriveBinding {
  connectionString: string;
}

interface WorkerEnv {
  APP_ENV: string;
  DATABASE_SCHEMA: string;
  ADMIN_DB: HyperdriveBinding;
  RUNTIME_DB: HyperdriveBinding;
  AUTH_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SMTP_URL?: string;
  EMAIL_USER?: string;
  EMAIL_PASSWORD?: string;
  MAIL_FROM?: string;
  PUBLIC_API_URL: string;
  CORS_ORIGINS: string;
  WEB_DOMAIN: string;
  PHOTOS: import('../../api/src/cloudflare-photo-services.js').R2PhotoBucket;
  IMAGES: import('../../api/src/cloudflare-photo-services.js').ImagesBinding;
}

type Runtime = {
  app: import('fastify').FastifyInstance;
  adminQuery<T extends import('pg').QueryResultRow>(sql: string): Promise<T[]>;
  verifyDatabaseBoundaries(): Promise<void>;
  withRequestDatabase: typeof import('../../api/src/db.js').withRequestDatabase;
  cleanupRateLimitBuckets(): Promise<number>;
  retryPendingAccountDeletions(photos: import('../../api/src/photo-services.js').PhotoStorage): Promise<void>;
  photos: import('../../api/src/photo-services.js').PhotoStorage;
  config: { isProduction: boolean };
};

const securityGate = databaseGate();

function databaseUnavailable(method: string): Response {
  const read = method === 'GET' || method === 'HEAD';
  const headers = new Headers({ 'cache-control': 'no-store' });
  if (read) headers.set('retry-after', '60');
  return Response.json(
    { error: read ? 'FindNearPG is temporarily unavailable. Please try again shortly.'
      : 'We could not confirm this change. Refresh to check its status before trying again.', code: 'service_unavailable' },
    { status: 503, headers },
  );
}

function reportUnavailable(stage: string, start: number, error?: unknown): void {
  const code = error instanceof Error && 'code' in error && typeof error.code === 'string'
    && /^[A-Z0-9_]{3,32}$/.test(error.code) ? error.code : undefined;
  const checks = error instanceof Error && error.name === 'DatabaseGateError'
    && 'findings' in error && Array.isArray(error.findings)
    ? [...new Set(error.findings.map(f => f.category).filter(c => typeof c === 'string' && /^[a-z_]+$/.test(c)))]
    : undefined;
  const reason = error instanceof Error && error.name === 'DatabaseGateError' ? 'policy_mismatch'
    : error instanceof Error && /timeout|timed out/i.test(error.message) ? 'timeout'
    : error instanceof Error && /connection|socket/i.test(error.message) ? 'connection'
    : error instanceof Error && error.name === 'AbortError' ? 'cancelled' : 'other';
  console.error(JSON.stringify({ event: 'api_unavailable', stage, code, checks, reason, elapsedMs: Date.now() - start }));
}

function missingBindings(workerEnv: WorkerEnv): string[] {
  const missing: string[] = [];
  if (!workerEnv.ADMIN_DB) missing.push('ADMIN_DB');
  if (!workerEnv.RUNTIME_DB) missing.push('RUNTIME_DB');
  // Upload validation can supply a short stand-in for an encrypted binding.
  // Only initialize Fastify with a production-strength secret at runtime.
  if (typeof workerEnv.AUTH_SECRET !== 'string' || workerEnv.AUTH_SECRET.length < 32
      || /change-me/i.test(workerEnv.AUTH_SECRET)) missing.push('AUTH_SECRET');
  return missing;
}

function exposeWorkerEnvironment(workerEnv: WorkerEnv): void {
  const values: Record<string, string | undefined> = {
    FINDNEARPG_WORKER: '1',
    APP_ENV: workerEnv.APP_ENV,
    DATABASE_SCHEMA: workerEnv.DATABASE_SCHEMA,
    AUTH_SECRET: workerEnv.AUTH_SECRET,
    GOOGLE_CLIENT_ID: workerEnv.GOOGLE_CLIENT_ID ?? '',
    GOOGLE_CLIENT_SECRET: workerEnv.GOOGLE_CLIENT_SECRET ?? '',
    SMTP_URL: workerEnv.SMTP_URL ?? '',
    EMAIL_USER: workerEnv.EMAIL_USER ?? '',
    EMAIL_PASSWORD: workerEnv.EMAIL_PASSWORD ?? '',
    MAIL_FROM: workerEnv.MAIL_FROM?.trim() || workerEnv.EMAIL_USER?.trim() || '',
    PUBLIC_API_URL: workerEnv.PUBLIC_API_URL,
    CORS_ORIGINS: workerEnv.CORS_ORIGINS,
    WEB_DOMAIN: workerEnv.WEB_DOMAIN,
  };
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === 'string') process.env[name] = value;
  }
}

async function createRuntime(workerEnv: WorkerEnv): Promise<Runtime> {
  exposeWorkerEnvironment(workerEnv);
  const [appModule, databaseModule, rateLimits, deletions, photoModule, configModule] = await Promise.all([
    import('../../api/src/app.js'),
    import('../../api/src/db.js'),
    import('../../api/src/rate-limit-store.js'),
    import('../../api/src/account-deletion.js'),
    import('../../api/src/cloudflare-photo-services.js'),
    import('../../api/src/config.js'),
  ]);
  const services = photoModule.createCloudflarePhotoServices(workerEnv.PHOTOS, workerEnv.IMAGES);
  const app = appModule.buildApp(services);
  await app.ready();
  app.server.listen(HTTP_PORT);
  return {
    app,
    adminQuery: databaseModule.adminQuery,
    verifyDatabaseBoundaries: databaseModule.verifyDatabaseBoundaries,
    withRequestDatabase: databaseModule.withRequestDatabase,
    cleanupRateLimitBuckets: rateLimits.cleanupRateLimitBuckets,
    retryPendingAccountDeletions: deletions.retryPendingAccountDeletions,
    photos: services.photos,
    config: configModule.config,
  };
}

// Fastify compiles its route matchers with new Function. Workers permit that
// during module initialization only. Connections still open inside each request.
const runtime = missingBindings(env).length ? undefined : await createRuntime(env);

async function ensureDatabaseGate(runtime: Runtime): Promise<void> {
  await securityGate(async () => {
    await runtime.verifyDatabaseBoundaries();
    if (runtime.config.isProduction) {
      const demo = await runtime.adminQuery<{ present: number }>(`select 1 as present from properties where is_demo
        union all select 1 from app_users where lower(email) like '%@findnearpg.test' limit 1`);
      if (demo.length) throw new Error('Production data gate rejected demo records');
    }
  });
}

async function serve(request: Request, workerEnv: WorkerEnv): Promise<Response> {
  const missing = missingBindings(workerEnv);
  if (!runtime || missing.length) {
    console.error(JSON.stringify({ event: 'api_unavailable', stage: 'bindings', missing }));
    return databaseUnavailable(request.method);
  }
  let stage = 'connection';
  const start = Date.now();
  try {
    return await runtime.withRequestDatabase(workerEnv, async () => {
      stage = 'database_checks';
      await ensureDatabaseGate(runtime);
      stage = 'request';
      const forwarded = new Headers(request.headers);
      forwarded.delete('x-forwarded-for');
      const clientIp = forwarded.get('cf-connecting-ip');
      if (clientIp && isIP(clientIp)) forwarded.set('x-forwarded-for', clientIp);
      const trustedRequest = new Request(request, { headers: forwarded });
      return handleAsNodeRequest(HTTP_PORT, trustedRequest);
    });
  } catch (error) {
    reportUnavailable(stage, start, error);
    return databaseUnavailable(request.method);
  }
}

export default {
  fetch(request: Request, workerEnv: WorkerEnv): Promise<Response> {
    return serve(request, workerEnv);
  },

  async scheduled(_controller: ScheduledController, workerEnv: WorkerEnv, context: ExecutionContext): Promise<void> {
    if (!runtime || missingBindings(workerEnv).length) return;
    context.waitUntil((async () => {
      let stage = 'maintenance_connection';
      const start = Date.now();
      try {
        await runtime.withRequestDatabase(workerEnv, async () => {
          stage = 'maintenance_gate';
          await ensureDatabaseGate(runtime);
          stage = 'maintenance_limits';
          await runtime.cleanupRateLimitBuckets();
          stage = 'maintenance_deletions';
          await runtime.retryPendingAccountDeletions(runtime.photos);
        });
      } catch (error) {
        reportUnavailable(stage, start, error);
      }
    })());
  },
} satisfies ExportedHandler<WorkerEnv>;
