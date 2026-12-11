import path from 'node:path';
import { readFile } from 'node:fs/promises';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';
import { ApiError } from './errors.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { listingRoutes } from './routes/listings.js';
import { ownerRoutes } from './routes/owner.js';
import { publicRoutes } from './routes/public.js';
import { tenantRoutes } from './routes/tenant.js';

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: config.isProduction || process.env.API_DEBUG === '1' ? { level: 'error' } : false,
    bodyLimit: 6 * 1024 * 1024,
    trustProxy: true,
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
    max: config.isProduction ? 120 : 2000,
    timeWindow: '1 minute',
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
      'LIMIT_FILE_SIZE': [400, 'validation'],
      'FST_REQ_FILE_TOO_LARGE': [400, 'validation'],
    };
    const mapped = code ? pgMap[code] : undefined;
    if (mapped) {
      const message =
        code === 'LIMIT_FILE_SIZE' || code === 'FST_REQ_FILE_TOO_LARGE'
          ? 'Photos must be 5 MB or smaller'
          : error.message;
      return reply.status(mapped[0]).send({ error: message, code: mapped[1] });
    }
    request.log.error(error);
    return reply.status(500).send({
      error: 'Something went wrong on our side. Try again in a moment.',
      code: 'server_error',
    });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send({ error: `No route for ${request.method} ${request.url}`, code: 'not_found' }),
  );

  app.get('/api/files/*', async (request, reply) => {
    const wildcard = (request.params as { '*': string })['*'] ?? '';
    const safe = path.normalize(wildcard).replace(/^([./\\])+/, '');
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(safe)) {
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    }
    const absolute = path.join(config.uploadDir, safe);
    if (!absolute.startsWith(config.uploadDir)) {
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    }
    try {
      const file = await readFile(absolute);
      const ext = safe.split('.').pop() ?? 'jpg';
      return reply
        .header('content-type', CONTENT_TYPES[ext] ?? 'application/octet-stream')
        .header('cache-control', 'public, max-age=86400')
        .send(file);
    } catch {
      return reply.status(404).send({ error: 'Photo not found', code: 'not_found' });
    }
  });

  app.register(
    async (api) => {
      await api.register(authRoutes);
      await api.register(listingRoutes);
      await api.register(tenantRoutes);
      await api.register(ownerRoutes);
      await api.register(adminRoutes);
      await api.register(publicRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
