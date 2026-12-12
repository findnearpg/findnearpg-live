import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { config } from './config.js';

export const pool = new Pool({
  ...config.database.connection,
  connectionTimeoutMillis: 10_000,
  max: config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
});

/** Request data pool. In staging and production it uses a separate login that
 * is a member only of the restricted findnearpg_runtime role. */
export const appPool = new Pool({
  ...config.runtimeDatabase.connection,
  connectionTimeoutMillis: 10_000,
  max: config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
});

for (const clientPool of [pool, appPool]) clientPool.on('error', (error) => {
  console.error('[db] idle client error', error.name);
});

/** Server-level query (migrations, auth, mail). Bypasses row level security. */
export async function adminQuery<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as never[]);
  return result.rows;
}

/** Fail closed when the configured runtime login can bypass the restricted role. */
export async function verifyDatabaseBoundaries(): Promise<void> {
  if (config.appEnv === 'local' && !config.runtimeDatabaseExplicit) return;
  const runtimeIdentity = await appPool.query<{
    current_user: string;
    active_schema: string | null;
    is_superuser: boolean;
    bypass_rls: boolean;
    create_role: boolean;
    create_db: boolean;
    member: boolean;
    create_schema: boolean;
  }>(`
    select current_user, current_schema() as active_schema,
      r.rolsuper as is_superuser, r.rolbypassrls as bypass_rls,
      r.rolcreaterole as create_role, r.rolcreatedb as create_db,
      pg_has_role(current_user, 'findnearpg_api', 'member') as member,
      has_schema_privilege(current_user, current_schema(), 'CREATE') as create_schema
    from pg_roles r where r.rolname = current_user
  `);
  const identity = runtimeIdentity.rows[0];
  if (!identity) throw new Error('Unable to verify the restricted database login');
  if (
    identity.active_schema !== config.runtimeDatabase.schema || identity.is_superuser ||
    identity.bypass_rls || identity.create_role || identity.create_db ||
    identity.create_schema || !identity.member
  ) {
    throw new Error('APP_DATABASE_URL is not restricted to the FindNearPG runtime role');
  }
  if (config.appEnv !== 'local') {
    const privileged = await pool.query<{ current_user: string }>('select current_user');
    if (identity.current_user === privileged.rows[0]?.current_user) {
      throw new Error('DATABASE_URL and APP_DATABASE_URL resolved to the same PostgreSQL login');
    }
  }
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
  const client = await appPool.connect();
  try {
    await client.query('begin');
    await client.query('set local role findnearpg_api');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.role', $2, true)", [ctx.userId ?? '', ctx.role]);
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
  await Promise.all([pool.end(), appPool.end()]);
}
