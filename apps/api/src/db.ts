import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { config } from './config.js';
import { checkLedger, DatabaseGateError, inspectSecurity, violation } from './database-security.js';
import { readOnly } from './security-catalog.js';

function createPool(options: ConstructorParameters<typeof Pool>[0], label: string): Pool {
  const pool = new Pool(options);
  pool.on('error', (error) => {
    console.error(`[db] ${label} idle client error`, error.name);
  });
  return pool;
}

export const pool = createPool({
  ...config.database.connection,
  connectionTimeoutMillis: 10_000,
  max: config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
}, 'admin');

/** Request data pool. In staging and production it uses a separate login that
 * is a member only of the restricted findnearpg_runtime role. */
const runtimePool = createPool({
  ...config.runtimeDatabase.connection,
  connectionTimeoutMillis: 10_000,
  max: config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
}, 'runtime');
export const appPool = {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
    return runtimePool.query<T>(text, params as never[]);
  },
  connect(): Promise<PoolClient> {
    return runtimePool.connect();
  },
  end(): Promise<void> {
    return runtimePool.end();
  },
};

/** Server-level query (migrations, auth, mail). Bypasses row level security. */
export async function adminQuery<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as never[]);
  return result.rows;
}

/** Startup reuses catalog checks without receiving the independent reader credential. */
export async function verifyDatabaseBoundaries(): Promise<void> {
  if (config.appEnv === 'local' && !config.runtimeDatabaseExplicit) return;
  const schema = config.runtimeDatabase.schema;
  if (schema !== 'public' && schema !== 'findnearpg') throw new Error('Invalid database schema');
  const service = await pool.connect();
  let deployment;
  let serviceVerified = false;
  try {
    // The catalog reader temporarily switches search_path to pg_catalog.
    // Check the service login's normal schema before entering that transaction.
    const current = await service.query<{ schema: string }>('select current_schema() as schema');
    if (current.rows[0]?.schema !== schema) {
      throw new DatabaseGateError([violation('identity', 'database/service', 'configured schema', 'mismatch')]);
    }
    deployment = await readOnly(service, async () => {
      const result = await service.query<{ login: string; database: string; namespace: number }>(
        'select current_user as login, current_database() as database, to_regnamespace($1)::oid as namespace',
        [schema],
      );
      const identity = result.rows[0];
      if (!identity) throw new Error('Missing database service identity');
      const owner = process.env.SECURITY_OWNER_ROLE || identity.login;
      return { identity, owner, ledger: await checkLedger(service, schema, owner) };
    });
    serviceVerified = true;
  } finally {
    // A failed read-only snapshot can leave a session in a transaction.
    service.release(!serviceVerified);
  }
  const client = await appPool.connect();
  let runtimeVerified = false;
  try {
    const identity = (await client.query<{
      login: string; database: string; namespace: number; active_schema: string;
    }>(`select current_user as login, current_database() as database,
        to_regnamespace($1)::oid as namespace, current_schema() as active_schema`, [schema])).rows[0];
    const privileged = deployment.identity;
    if (!identity || !privileged || identity.login === privileged.login ||
        identity.active_schema !== schema || identity.database !== privileged.database ||
        !identity.namespace || identity.namespace !== privileged.namespace) {
      throw new DatabaseGateError([violation('identity', 'database/session', 'matching target, distinct logins', 'mismatch')]);
    }
    const findings = await inspectSecurity(client, {
      schema, runtime: identity.login, database: identity.database,
      owner: deployment.owner,
    });
    findings.push(...deployment.ledger);
    if (findings.length) throw new DatabaseGateError(findings);
    runtimeVerified = true;
  } finally {
    client.release(!runtimeVerified);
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
  let discard = false;
  try {
    await client.query('begin');
    await client.query('set local role findnearpg_api');
    await client.query("select set_config('app.user_id', $1, true), set_config('app.role', $2, true)", [ctx.userId ?? '', ctx.role]);
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (error) {
    // A failed rollback must never return a connection with unknown session
    // state to the next caller. Preserve the original operation error.
    await client.query('rollback').catch(() => { discard = true; });
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function closePool(): Promise<void> {
  await Promise.all([pool.end(), appPool.end()]);
}
