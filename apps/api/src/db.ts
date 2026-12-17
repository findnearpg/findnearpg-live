import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { config } from './config.js';
import { postgresUrl } from './database-config.js';
import { checkLedger, DatabaseGateError, inspectSecurity, violation } from './database-security.js';
import { readOnly } from './security-catalog.js';

type DatabaseRole = 'admin' | 'app';
type DatabasePools = Record<DatabaseRole, Pool>;
const databaseScope = new AsyncLocalStorage<DatabasePools>();
const workerRuntime = process.env.FINDNEARPG_WORKER === '1';

class ContextPool {
  private readonly fallback: Pool;

  constructor(private readonly role: DatabaseRole, options: ConstructorParameters<typeof Pool>[0]) {
    this.fallback = new Pool(options);
    this.fallback.on('error', (error) => {
      console.error('[db] idle client error', error.name);
    });
  }

  private current(): Pool {
    const scoped = databaseScope.getStore()?.[this.role];
    if (scoped) return scoped;
    if (workerRuntime) throw new Error('Worker database access requires a request scope');
    return this.fallback;
  }

  query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
    return this.current().query<T>(text, values as never[]);
  }

  connect(): Promise<PoolClient> {
    return this.current().connect();
  }

  on(event: 'error', listener: (error: Error) => void): this {
    this.fallback.on(event, listener);
    return this;
  }

  end(): Promise<void> {
    return this.fallback.end();
  }
}

export const pool = new ContextPool('admin', {
  ...config.database.connection,
  connectionTimeoutMillis: 10_000,
  max: workerRuntime ? 1 : config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
});

/** Request data pool. In staging and production it uses a separate login that
 * is a member only of the restricted findnearpg_runtime role. */
export const appPool = new ContextPool('app', {
  ...config.runtimeDatabase.connection,
  connectionTimeoutMillis: 10_000,
  max: workerRuntime ? 1 : config.isProduction ? 12 : 5,
  idleTimeoutMillis: 10_000,
});

/** Workers discard database pools after each invocation and let PostgreSQL
 * handle transactions inside that request. Local Node servers keep warm pools. */
export async function withRequestDatabase<T>(
  origins: { ADMIN_DB: { connectionString: string }; RUNTIME_DB: { connectionString: string } },
  operation: () => Promise<T>,
): Promise<T> {
  if (!workerRuntime) throw new Error('Hyperdrive requires the Worker runtime');
  const adminUrl = postgresUrl(origins.ADMIN_DB.connectionString);
  const runtimeUrl = postgresUrl(origins.RUNTIME_DB.connectionString);
  const pools: DatabasePools = {
    admin: new Pool({ connectionString: adminUrl.href, connectionTimeoutMillis: 10_000, max: 1 }),
    app: new Pool({ connectionString: runtimeUrl.href, connectionTimeoutMillis: 10_000, max: 1 }),
  };
  for (const scoped of Object.values(pools)) {
    scoped.on('error', (error) => {
      // pg-cloudflare has a pending read when pool.end() closes the socket.
      // Keep identical errors during a live request and all other failures visible.
      if (scoped.ending && error instanceof TypeError && error.message === 'This socket has been closed.') return;
      console.error('[db] request client error', error.name);
    });
  }
  return databaseScope.run(pools, async () => {
    try {
      // pg opens a connection on first use. The startup gate verifies both
      // identities before serving, and health exercises the actual runtime role.
      // Do not open an administrative connection for every anonymous read.
      return await operation();
    } finally {
      await Promise.all([pools.admin.end(), pools.app.end()]);
    }
  });
}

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
