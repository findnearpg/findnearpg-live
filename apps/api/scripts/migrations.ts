import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { config } from '../src/config.js';
import { pool } from '../src/db.js';

const migrationsDir = path.resolve(import.meta.dirname, '../db/migrations');

type SchemaInventory = {
  targetTables: string[];
  targetHistory: string[];
  publicTables: string[];
  publicHistory: string[];
};

/** Refuse to bootstrap over application tables without recognizable history. */
export function schemaInitializationError(
  targetSchema: string,
  migrationFiles: string[],
  inventory: SchemaInventory,
  options: { allowPublicSource?: boolean } = {},
): string | null {
  const known = new Set(migrationFiles);
  const targetHasHistory = inventory.targetHistory.some((name) => known.has(name));
  const targetHasAppTables = inventory.targetTables.some((name) => name !== 'schema_migrations');
  if ((targetHasAppTables || inventory.targetHistory.length > 0) && !targetHasHistory) {
    return `Schema ${targetSchema} contains FindNearPG tables without recognized migration history; inspect and back up it before continuing`;
  }
  // Never fill a gap under a newer schema or run an older release over an
  // unknown ledger. Rows may be returned in any order by PostgreSQL.
  const applied = new Set(inventory.targetHistory);
  if (applied.size > migrationFiles.length ||
      migrationFiles.slice(0, applied.size).some(file => !applied.has(file))) {
    return `Schema ${targetSchema} migration history is not a prefix of this release; check the target and API version`;
  }

  if (targetSchema === 'findnearpg') {
    const publicHasAppTables = inventory.publicTables.some((name) => name !== 'schema_migrations');
    const publicHasHistory = inventory.publicHistory.some((name) => known.has(name));
    if ((publicHasAppTables || publicHasHistory) && !targetHasHistory && !options.allowPublicSource) {
      return 'FindNearPG data or migration history exists in public; set DATABASE_SCHEMA=public or complete an explicit backed-up schema migration first';
    }
  }
  return null;
}

async function inspectSchema(client: PoolClient, schema: string) {
  const tables = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables
     where table_schema = $1 and table_type = 'BASE TABLE'`,
    [schema],
  );
  const names = tables.rows.map((row) => row.table_name);
  const history = names.includes('schema_migrations')
    ? (await client.query<{ name: string }>(`select name from ${schema}.schema_migrations`)).rows.map((row) => row.name)
    : [];
  return { tables: names, history };
}

/** Install the schema, policies and grants atomically, using one session. */
export async function migrate(options: { allowPublicSource?: boolean } = {}) {
  const files = (await readdir(migrationsDir)).filter(file => file.endsWith('.sql')).sort();
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query('begin');
    await client.query("select pg_advisory_xact_lock(hashtext('findnearpg.migrations'))");
    const targetSchema = config.database.schema;
    if (config.database.privateSchema) {
      const legacy = await inspectSchema(client, 'public');
      const targetBeforeCreate = await inspectSchema(client, targetSchema);
      const blocked = schemaInitializationError(targetSchema, files, {
        targetTables: targetBeforeCreate.tables,
        targetHistory: targetBeforeCreate.history,
        publicTables: legacy.tables,
        publicHistory: legacy.history,
      }, options);
      if (blocked) throw new Error(blocked);
      // An existing schema owner need not hold database-wide CREATE.
      const namespace = await client.query("select 1 from pg_namespace where nspname = 'findnearpg'");
      if (!namespace.rowCount) await client.query('create schema findnearpg');
      await client.query('revoke all on schema findnearpg from public');
      const access = await client.query<{ isolated: boolean }>(`
        select current_schema() = 'findnearpg' and not exists (
          select 1 from pg_roles where rolname in ('anon', 'authenticated', 'service_role')
            and has_schema_privilege(oid, 'findnearpg', 'USAGE')
        ) as isolated
      `);
      if (!access.rows[0]?.isolated) {
        throw new Error('Expected a private findnearpg schema inaccessible to public-facing database roles');
      }
    }
    await client.query(`
      create table if not exists schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      );
      alter table schema_migrations enable row level security;
    `);
    const history = await client.query<{ name: string }>('select name from schema_migrations');
    const known = new Set(history.rows.map(row => row.name));
    const targetInventory = await inspectSchema(client, targetSchema);
    const blocked = schemaInitializationError(targetSchema, files, {
      targetTables: targetInventory.tables,
      targetHistory: history.rows.map((row) => row.name),
      publicTables: targetSchema === 'public' ? targetInventory.tables : [],
      publicHistory: targetSchema === 'public' ? history.rows.map((row) => row.name) : [],
    }, options);
    if (blocked) throw new Error(blocked);
    for (const file of files) {
      if (known.has(file)) continue;
      const sql = await readFile(path.join(migrationsDir, file), 'utf8');
      try {
        await client.query(sql);
      } catch (error) {
        throw new Error(`Failed ${file}: ${(error as Error).message}`, { cause: error });
      }
      await client.query('insert into schema_migrations (name) values ($1)', [file]);
      applied.push(file);
    }
    // Verify the same role switch and RLS-protected query used by the API.
    await client.query('set local role findnearpg_api');
    await client.query('select id from properties limit 1');
    await client.query('commit');
    return applied;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
