import { handleAsNodeRequest } from 'cloudflare:node';
import { isIP } from 'node:net';
import process from 'node:process';
import { resolveSmtpUrl } from './smtp-url.js';

const HTTP_PORT = 8787;

interface HyperdriveBinding {
  connectionString: string;
}

interface WorkerEnv {
  APP_ENV: string;
  DATABASE_SCHEMA: string;
  ADMIN_DB?: HyperdriveBinding;
  RUNTIME_DB?: HyperdriveBinding;
  AUTH_SECRET?: string;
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
  withRequestDatabase<T>(operation: () => Promise<T>): Promise<T>;
  cleanupRateLimitBuckets(): Promise<number>;
  retryPendingAccountDeletions(photos: import('../../api/src/photo-services.js').PhotoStorage): Promise<void>;
  photos: import('../../api/src/photo-services.js').PhotoStorage;
  config: { isProduction: boolean };
};

let runtimePromise: Promise<Runtime> | undefined;
let securityGate: Promise<void> | undefined;

function databaseUnavailable(): Response {
  return Response.json(
    { error: 'FindNearPG is temporarily unavailable. Please try again shortly.', code: 'service_unavailable' },
    { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '60' } },
  );
}

function secretsReady(workerEnv: WorkerEnv): boolean {
  const hasPostgresConnection = (binding: HyperdriveBinding | undefined): boolean => {
    if (!binding || typeof binding.connectionString !== 'string') return false;
    try {
      const url = new URL(binding.connectionString);
      return ['postgres:', 'postgresql:'].includes(url.protocol) && Boolean(url.hostname);
    } catch {
      return false;
    }
  };
  return hasPostgresConnection(workerEnv.ADMIN_DB) &&
    hasPostgresConnection(workerEnv.RUNTIME_DB) &&
    typeof workerEnv.AUTH_SECRET === 'string' && workerEnv.AUTH_SECRET.length > 0;
}

function exposeWorkerEnvironment(workerEnv: WorkerEnv): void {
  const values: Record<string, string | undefined> = {
    FINDNEARPG_WORKER: '1',
    APP_ENV: workerEnv.APP_ENV,
    DATABASE_SCHEMA: workerEnv.DATABASE_SCHEMA,
    DATABASE_URL: workerEnv.ADMIN_DB?.connectionString,
    APP_DATABASE_URL: workerEnv.RUNTIME_DB?.connectionString,
    AUTH_SECRET: workerEnv.AUTH_SECRET,
    SMTP_URL: resolveSmtpUrl({
      smtpUrl: workerEnv.SMTP_URL,
      emailUser: workerEnv.EMAIL_USER,
      emailPassword: workerEnv.EMAIL_PASSWORD,
    }) ?? '',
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

async function getRuntime(workerEnv: WorkerEnv): Promise<Runtime> {
  if (!secretsReady(workerEnv)) throw new Error('Required API secrets are missing');
  runtimePromise ??= createRuntime(workerEnv).catch((error: unknown) => {
    runtimePromise = undefined;
    throw error;
  });
  return runtimePromise;
}

async function ensureDatabaseGate(runtime: Runtime): Promise<void> {
  securityGate ??= (async () => {
    await runtime.verifyDatabaseBoundaries();
    if (runtime.config.isProduction) {
      const demo = await runtime.adminQuery<{ present: number }>(`select 1 as present from properties where is_demo
        union all select 1 from app_users where lower(email) like '%@findnearpg.test' limit 1`);
      if (demo.length) throw new Error('Production data gate rejected demo records');
    }
  })().catch((error: unknown) => {
    securityGate = undefined;
    throw error;
  });
  await securityGate;
}

async function serve(request: Request, workerEnv: WorkerEnv): Promise<Response> {
  if (!secretsReady(workerEnv)) return databaseUnavailable();
  try {
    const runtime = await getRuntime(workerEnv);
    return await runtime.withRequestDatabase(async () => {
      await ensureDatabaseGate(runtime);
      const forwarded = new Headers(request.headers);
      forwarded.delete('x-forwarded-for');
      const clientIp = forwarded.get('cf-connecting-ip');
      if (clientIp && isIP(clientIp)) forwarded.set('x-forwarded-for', clientIp);
      const trustedRequest = new Request(request, { headers: forwarded });
      return handleAsNodeRequest(HTTP_PORT, trustedRequest);
    });
  } catch (error) {
    console.error('[api] request unavailable', error instanceof Error ? error.name : 'unknown');
    return databaseUnavailable();
  }
}

export default {
  fetch(request: Request, workerEnv: WorkerEnv): Promise<Response> {
    return serve(request, workerEnv);
  },

  async scheduled(_controller: ScheduledController, workerEnv: WorkerEnv, context: ExecutionContext): Promise<void> {
    if (!secretsReady(workerEnv)) return;
    context.waitUntil((async () => {
      try {
        const runtime = await getRuntime(workerEnv);
        await runtime.withRequestDatabase(async () => {
          await ensureDatabaseGate(runtime);
          await runtime.cleanupRateLimitBuckets();
          await runtime.retryPendingAccountDeletions(runtime.photos);
        });
      } catch (error) {
        console.error('[api] scheduled maintenance unavailable', error instanceof Error ? error.name : 'unknown');
      }
    })());
  },
} satisfies ExportedHandler<WorkerEnv>;
