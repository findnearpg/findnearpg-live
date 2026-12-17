import { createHmac } from 'node:crypto';
import { config } from './config.js';
import { query } from './db.js';

type StoreOptions = {
  timeWindow?: number;
  groupId?: string;
  routeInfo?: { method?: string | string[]; url?: string };
};

type StoreCallback = (error: Error | null, result?: { current: number; ttl: number }) => void;

/** Fastify rate-limit store backed by an atomic D1 upsert. */
export class D1RateLimitStore {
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
    query<{ current: number; ttl: number }>(
      `insert into rate_limit_buckets(bucket_key, current_count, expires_at) values (?1, 1, ?2 + ?3)
       on conflict(bucket_key) do update set
         current_count = case when expires_at <= ?2 then 1 else current_count + 1 end,
         expires_at = case when expires_at <= ?2 then excluded.expires_at else expires_at end
       returning current_count as current, max(1, expires_at - ?2) as ttl`,
      [bucket, Date.now(), this.timeWindow],
    ).then(
      ({ rows }) => callback(null, rows[0]),
      (error: Error) => callback(error),
    );
  }

  child(options: object): D1RateLimitStore {
    // Fastify supplies the merged limit options with route metadata nested in routeInfo.
    const child = options as StoreOptions;
    const method = child.routeInfo?.method;
    const methodKey = Array.isArray(method) ? method.join(',') : method ?? 'ALL';
    const groupId = child.groupId ?? `${methodKey}:${child.routeInfo?.url ?? 'global'}`;
    return new D1RateLimitStore({ ...this.options, ...child, groupId });
  }
}

export async function cleanupRateLimitBuckets(): Promise<number> {
  const result = await query(`delete from rate_limit_buckets where bucket_key in (
    select bucket_key from rate_limit_buckets where expires_at <= ?1 order by expires_at limit 5000
  )`, [Date.now()]);
  return result.rowCount;
}
