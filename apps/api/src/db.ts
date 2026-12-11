import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { config } from './config.js';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
});

pool.on('error', (error) => {
  console.error('[db] idle client error', error.message);
});

/** Server-level query (migrations, auth, mail). Bypasses row level security. */
export async function query<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as never[]);
  return result.rows;
}

export type SessionContext = { userId: string | null; role: string };

/**
 * Runs a callback inside a transaction as the restricted API role with the
 * caller's identity in app.user_id. Row level security policies decide what
 * the callback can read and write; the server never filters ownership in JS.
 */
export async function withUser<T>(
  ctx: SessionContext,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role findnearpg_api');
    await client.query(`set local app.user_id = '${ctx.userId ?? ''}'`);
    await client.query(`set local app.role = '${ctx.role.replace(/'/g, "''")}'`);
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
