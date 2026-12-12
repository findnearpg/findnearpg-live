import { createHmac } from 'node:crypto';
import { config } from './config.js';
import { appPool } from './db.js';

type StoreOptions = {
  timeWindow?: number;
  groupId?: string;
  routeInfo?: { method?: string | string[]; url?: string };
};

type StoreCallback = (error: Error | null, result?: { current: number; ttl: number }) => void;

/** Fastify rate-limit store backed by atomic PostgreSQL functions. */
export class PostgresRateLimitStore {
  private readonly options: StoreOptions;
  private readonly timeWindow: number;
  private readonly namespace: string;

  constructor(options: object) {
    this.options = options as StoreOptions;
    this.timeWindow = typeof this.options.timeWindow === 'number' ? this.options.timeWindow : 60_000;
    this.namespace = this.options.groupId ?? 'global';
  }

  incr(key: string, callback: StoreCallback): void {
    const bucket = createHmac('sha256', config.authSecret)
      .update(`${this.namespace}\0${key}`)
      .digest('hex');
    appPool.query<{ current: number; ttl: number }>(
      'select * from fn_rate_limit_incr($1, $2)',
      [bucket, this.timeWindow],
    ).then(
      ({ rows }) => callback(null, rows[0]),
      (error: Error) => callback(error),
    );
  }

  child(options: object): PostgresRateLimitStore {
    // Fastify supplies the merged limit options with route metadata nested in routeInfo.
    const child = options as StoreOptions;
    const method = child.routeInfo?.method;
    const methodKey = Array.isArray(method) ? method.join(',') : method ?? 'ALL';
    const groupId = child.groupId ?? `${methodKey}:${child.routeInfo?.url ?? 'global'}`;
    return new PostgresRateLimitStore({ ...this.options, ...child, groupId });
  }
}

export async function cleanupRateLimitBuckets(): Promise<number> {
  const { rows } = await appPool.query<{ fn_rate_limit_cleanup: number }>(
    'select fn_rate_limit_cleanup()',
  );
  return rows[0]?.fn_rate_limit_cleanup ?? 0;
}
