import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';
import { identifyPortal } from './web-portal.js';
import { bearerToken, resolveSession } from './auth.js';
import { withUser } from './db.js';
import { PostgresRateLimitStore } from './rate-limit-store.js';
import { ApiError } from './errors.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { listingRoutes } from './routes/listings.js';
import { ownerRoutes } from './routes/owner.js';
import { publicRoutes } from './routes/public.js';
import { tenantRoutes } from './routes/tenant.js';
import { pushRoutes } from './push.js';
import {
  isPhotoRenditionFormat,
  isPhotoRenditionWidth,
  type ApiServices,
  type PhotoRenditionFormat,
  type PhotoRenditionWidth,
} from './photo-services.js';

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const RENDITION_CONTENT_TYPES: Record<PhotoRenditionFormat, string> = {
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

async function health() {
  // A database login alone doesn't prove migrations and role grants are ready.
  await withUser({ userId: null, role: 'anon' }, (client) =>
    client.query('select id from properties limit 0'),
  );
  return { ok: true, env: config.appEnv };
}

export function buildApp(services: ApiServices): FastifyInstance {
  const app = Fastify({
    logger: config.isProduction || process.env.API_DEBUG === '1' ? { level: 'error' } : false,
    genReqId: () => randomUUID(),
    bodyLimit: 128 * 1024,
    trustProxy: typeof config.trustProxy === 'boolean'
      ? config.trustProxy
      : config.trustProxy?.length ? config.trustProxy : false,
    requestTimeout: 30_000,
  });

  app.decorateRequest('portal', null);
  app.decorateRequest('nativeApp', false);
  app.addHook('onRequest', async (request, reply) => {
    reply.header('cache-control', 'no-store')
      .header('x-content-type-options', 'nosniff')
      .header('x-request-id', request.id);
    identifyPortal(request);
  });
  app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
      // Expo Go and native clients send no Origin; anything else must be listed.
      callback(null, config.corsOrigins.includes(origin));
    },
    credentials: false,
  });
  app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
  app.register(rateLimit, {
    max: config.localDiagnostics ? 2000 : 180,
    timeWindow: '1 minute',
    store: PostgresRateLimitStore,
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof ApiError) {
      return reply.status(error.statusCode).send({
        error: error.message,
        code: error.code,
        details: error.details,
      });
    }
    if ((error as { validation?: unknown }).validation) {
      return reply.status(400).send({ error: 'Check the request and try again', code: 'validation' });
    }
    const code = (error as { code?: string }).code;
    if (code && /^(?:08[0-9A-Z]{3}|53300|57P0[123]|57014|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE)$/.test(code)) {
      // Never log driver messages or query parameters. A lost response to a
      // write can mean the transaction committed, so do not encourage replay.
      const read = request.method === 'GET' || request.method === 'HEAD';
      request.log.error({ event: 'api_unavailable', stage: 'database_request', code, route: request.routeOptions.url },
        'Database unavailable');
      if (read) reply.header('retry-after', '30');
      return reply.status(503).send({ code: 'service_unavailable',
        error: read ? 'Temporarily unavailable. Try again shortly.'
          : 'We could not confirm this change. Refresh to check its status before trying again.' });
    }
    const pgMap: Record<string, [number, string]> = {
      FN400: [400, 'validation'],
      FN403: [403, 'forbidden'],
      FN404: [404, 'not_found'],
      FN409: [409, 'conflict'],
      '42501': [403, 'forbidden'],
      '22000': [400, 'validation'],
      '23514': [400, 'validation'],
      '23505': [409, 'conflict'],
      '23503': [409, 'conflict'],
      '22P02': [400, 'validation'],
      LIMIT_FILE_SIZE: [400, 'validation'],
      FST_REQ_FILE_TOO_LARGE: [400, 'validation'],
    };
    const mapped = code && Object.hasOwn(pgMap, code) ? pgMap[code] : undefined;
    if (mapped) {
      const message =
        code === 'LIMIT_FILE_SIZE' || code === 'FST_REQ_FILE_TOO_LARGE'
          ? 'Photos must be 5 MB or smaller'
          : code?.startsWith('FN') || code === '22000'
            ? error.message
            : mapped[0] === 409
              ? 'This change conflicts with existing data.'
              : mapped[0] === 403
                ? 'This action is not allowed.'
                : 'Check the details you entered.';
      return reply.status(mapped[0]).send({ error: message, code: mapped[1] });
    }
    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      const limited = error.statusCode === 429;
      return reply.status(error.statusCode).send({
        error: limited ? 'Too many requests. Try again shortly.' : 'Check the request and try again.',
        code: limited ? 'rate_limited' : 'validation',
      });
    }
    request.log.error({ code, route: request.routeOptions.url, type: error.name }, 'Request failed');
    return reply.status(500).send({
      error: 'Something went wrong on our side. Try again in a moment.',
      code: 'server_error',
    });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply
      .status(404)
      .send({ error: 'This endpoint was not found.', code: 'not_found' }),
  );

  app.get('/', health);
  app.get('/api/health', health);

  app.get('/api/files/*', async (request, reply) => {
    const wildcard = (request.params as { '*': string })['*'] ?? '';
    const safe = wildcard;
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(safe)) {
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    }
    const query = request.query as Record<string, unknown>;
    const requestedWidth = query.w;
    const requestedFormat = query.f;
    const hasRendition = requestedWidth !== undefined || requestedFormat !== undefined;
    let width: PhotoRenditionWidth | undefined;
    let format: PhotoRenditionFormat | undefined;
    if (hasRendition) {
      const parsedWidth = typeof requestedWidth === 'string' ? Number(requestedWidth) : NaN;
      if (!isPhotoRenditionWidth(parsedWidth) || String(parsedWidth) !== requestedWidth ||
          !isPhotoRenditionFormat(requestedFormat)) {
        return reply.status(400).send({ error: 'Photo size or format is invalid', code: 'validation' });
      }
      width = parsedWidth;
      format = requestedFormat;
    }
    if (!services.photos.configured) {
      return reply.status(503).header('cache-control', 'no-store').send({
        error: 'Image storage is not configured yet.',
        code: 'service_unavailable',
      });
    }
    const user = await resolveSession(bearerToken(request), request.portal);
    const visible = await withUser({ userId: user?.id ?? null, role: user?.role ?? 'anon' }, (client) =>
      client.query('select 1 from property_photos where property_id = $1 and storage_path = $2', [
        safe.split('/')[0],
        safe,
      ]),
    );
    if (!visible.rowCount)
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    try {
      const file = await services.photos.get(safe);
      if (!file) return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
      const ext = safe.split('.').pop() ?? 'jpg';
      const cacheControl = user ? 'private, no-store' : 'public, max-age=300, must-revalidate';
      const response = width && format
        ? await services.photoRenditioner.render(file, width, format, cacheControl)
        : file;
      return reply
        .header('content-type', format ? RENDITION_CONTENT_TYPES[format] : CONTENT_TYPES[ext] ?? 'application/octet-stream')
        .header('cache-control', cacheControl)
        .send(response);
    } catch {
      if (width && format) {
        return reply
          .status(503)
          .header('cache-control', 'no-store')
          .header('retry-after', '30')
          .send({ error: 'Photo processing is temporarily unavailable', code: 'service_unavailable' });
      }
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    }
  });

  app.register(
    async (api) => {
      await api.register(authRoutes, { photos: services.photos });
      await api.register(listingRoutes);
      await api.register(tenantRoutes);
      await api.register(pushRoutes);
      await api.register(ownerRoutes, services);
      await api.register(adminRoutes);
      await api.register(publicRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
