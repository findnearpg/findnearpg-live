import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { constants as fsConstants } from 'node:fs';
import { copyFile, lstat, mkdir, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PoolClient } from 'pg';
import { config } from '../src/config.js';
import { closePool, pool } from '../src/db.js';
import { migrate } from './migrations.js';

type Edge = { parent: string; child: string };
type Column = {
  column_name: string;
  data_type: string;
  udt_name: string;
  is_identity: 'YES' | 'NO';
  is_generated: string;
  is_nullable: 'YES' | 'NO';
  column_default: string | null;
};

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
const qualified = (schema: string, table: string) => `${quote(schema)}.${quote(table)}`;

export function orderTables(parentNames: string[], edges: Edge[]): string[] {
  const parents = new Set(parentNames);
  const incoming = new Map(parentNames.map((name) => [name, 0]));
  const children = new Map(parentNames.map((name) => [name, new Set<string>()]));
  for (const { parent, child } of edges) {
    if (!parents.has(parent) || !parents.has(child) || parent === child) {
      if (parent === child) throw new Error(`Cannot safely copy self-referencing table ${parent}`);
      continue;
    }
    if (children.get(parent)!.has(child)) continue;
    children.get(parent)!.add(child);
    incoming.set(child, incoming.get(child)! + 1);
  }
  const ready = parentNames.filter((name) => incoming.get(name) === 0).sort();
  const ordered: string[] = [];
  while (ready.length) {
    const name = ready.shift()!;
    ordered.push(name);
    for (const child of children.get(name)!) {
      incoming.set(child, incoming.get(child)! - 1);
      if (incoming.get(child) === 0) {
        ready.push(child);
        ready.sort();
      }
    }
  }
  if (ordered.length !== parentNames.length) {
    throw new Error('Foreign-key cycle found; copy plan requires an explicit constraint strategy');
  }
  return ordered;
}

async function digest(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function safeUploadPath(root: string, relative: string): string {
  if (!relative || relative.includes('\\') || relative.startsWith('/')) {
    throw new Error('Unsafe upload reference encountered; copy stopped');
  }
  const segments = relative.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error('Unsafe upload reference encountered; copy stopped');
  }
  const absolute = path.resolve(root, ...segments);
  const rel = path.relative(root, absolute);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Upload reference escapes its configured directory; copy stopped');
  }
  return absolute;
}

async function referencedUploads(sourceSchema: string): Promise<string[]> {
  const rows = await pool.query<{ storage_path: string }>(
    `select storage_path from ${qualified(sourceSchema, 'property_photos')}
     union select storage_path from ${qualified(sourceSchema, 'owner_documents')}
       where storage_path is not null`,
  );
  return [...new Set(rows.rows.map((row) => row.storage_path))].sort();
}

async function copyAndVerifyUploads(
  keys: string[],
  sourceRoot: string,
  targetRoot: string,
): Promise<{ copied: string[]; hashes: Map<string, string> }> {
  const copied: string[] = [];
  const hashes = new Map<string, string>();
  if (!keys.length) return { copied, hashes };
  const sourceReal = await realpath(sourceRoot);
  await mkdir(targetRoot, { recursive: true });
  const targetReal = await realpath(targetRoot);
  try {
    for (const key of keys) {
      const source = safeUploadPath(sourceReal, key);
      const target = safeUploadPath(targetReal, key);
      const sourceInfo = await lstat(source);
      if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink()) {
        throw new Error('Upload reference is not a regular file; copy stopped');
      }
      const sourceActual = await realpath(source);
      if (!sourceActual.startsWith(`${sourceReal}${path.sep}`)) {
        throw new Error('Upload reference resolves outside the source directory; copy stopped');
      }
      const sourceHash = await digest(sourceActual);
      const targetDirectory = path.dirname(target);
      await mkdir(targetDirectory, { recursive: true });
      const actualTargetDirectory = await realpath(targetDirectory);
      if (!actualTargetDirectory.startsWith(`${targetReal}${path.sep}`)) {
        throw new Error('Target upload directory resolves outside its configured directory; copy stopped');
      }
      if (!target.startsWith(`${targetReal}${path.sep}`)) {
        throw new Error('Upload reference resolves outside the target directory; copy stopped');
      }
      try {
        const targetActual = await realpath(target);
        if (!targetActual.startsWith(`${targetReal}${path.sep}`)) {
          throw new Error('Target upload resolves outside its configured directory; copy stopped');
        }
        if ((await digest(targetActual)) !== sourceHash) {
          throw new Error('Target upload already exists with different content; copy stopped');
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        await copyFile(sourceActual, target, fsConstants.COPYFILE_EXCL);
        copied.push(target);
        const copiedReal = await realpath(target);
        if (!copiedReal.startsWith(`${targetReal}${path.sep}`)) {
          throw new Error('Copied upload resolves outside its configured directory; copy stopped');
        }
        if ((await digest(copiedReal)) !== sourceHash) {
          throw new Error('Copied upload hash does not match its source; copy stopped');
        }
      }
      hashes.set(key, sourceHash);
    }
  } catch (error) {
    await Promise.all(copied.map((file) => rm(file, { force: true })));
    throw error;
  }
  return { copied, hashes };
}

async function listTables(schema: string): Promise<string[]> {
  const result = await pool.query<{ table_name: string }>(
    `select table_name from information_schema.tables
     where table_schema = $1 and table_type = 'BASE TABLE'
       and table_name <> 'schema_migrations'
     order by table_name`,
    [schema],
  );
  return result.rows.map((row) => row.table_name);
}

async function tableColumns(schema: string, table: string): Promise<Column[]> {
  const result = await pool.query<Column>(
    `select column_name, data_type, udt_name, is_identity, is_generated,
            is_nullable, column_default
     from information_schema.columns where table_schema = $1 and table_name = $2
     order by ordinal_position`,
    [schema, table],
  );
  return result.rows;
}

async function foreignKeyEdges(schema: string): Promise<Edge[]> {
  const result = await pool.query<Edge>(
    `select distinct child.relname as child, parent.relname as parent
     from pg_constraint c
     join pg_class child on child.oid = c.conrelid
     join pg_namespace child_ns on child_ns.oid = child.relnamespace
     join pg_class parent on parent.oid = c.confrelid
     join pg_namespace parent_ns on parent_ns.oid = parent.relnamespace
     where c.contype = 'f' and child_ns.nspname = $1 and parent_ns.nspname = $1`,
    [schema],
  );
  return result.rows;
}

async function primaryKeyColumns(schema: string, table: string): Promise<string[]> {
  const result = await pool.query<{ column_name: string }>(
    `select kcu.column_name
     from information_schema.table_constraints tc
     join information_schema.key_column_usage kcu
       on kcu.constraint_catalog = tc.constraint_catalog
      and kcu.constraint_schema = tc.constraint_schema
      and kcu.constraint_name = tc.constraint_name
     where tc.constraint_type = 'PRIMARY KEY' and tc.table_schema = $1 and tc.table_name = $2
     order by kcu.ordinal_position`,
    [schema, table],
  );
  return result.rows.map((row) => row.column_name);
}

async function syncSequences(client: PoolClient, sourceSchema: string, targetSchema: string) {
  const result = await client.query<{ sequence_name: string; table_name: string; column_name: string }>(
    `select sequence.relname as sequence_name, table_rel.relname as table_name,
            attribute.attname as column_name
     from pg_class sequence
     join pg_namespace sequence_ns on sequence_ns.oid = sequence.relnamespace
     join pg_depend dependency on dependency.objid = sequence.oid and dependency.deptype in ('a', 'i')
     join pg_class table_rel on table_rel.oid = dependency.refobjid
     join pg_namespace table_ns on table_ns.oid = table_rel.relnamespace
     join pg_attribute attribute on attribute.attrelid = table_rel.oid and attribute.attnum = dependency.refobjsubid
     where sequence.relkind = 'S' and sequence_ns.nspname = $1 and table_ns.nspname = $1`,
    [sourceSchema],
  );
  for (const sequence of result.rows) {
    const targetSequence = await client.query<{ target: string | null }>(
      'select to_regclass($1)::text as target',
      [`${targetSchema}.${sequence.sequence_name}`],
    );
    if (!targetSequence.rows[0]?.target) {
      throw new Error(`Target is missing sequence for ${sequence.table_name}.${sequence.column_name}`);
    }
    const sourceValue = await client.query<{ last_value: string; is_called: boolean }>(
      `select last_value::text, is_called from ${qualified(sourceSchema, sequence.sequence_name)}`,
    );
    const maximum = await client.query<{ maximum: string | null }>(
      `select max(${quote(sequence.column_name)})::text as maximum from ${qualified(sourceSchema, sequence.table_name)}`,
    );
    const maxValue = maximum.rows[0]!.maximum === null ? 0 : Number(maximum.rows[0]!.maximum);
    const lastValue = Number(sourceValue.rows[0]!.last_value);
    const value = Math.max(lastValue, maxValue || 1);
    await client.query('select setval($1::regclass, $2::bigint, $3::boolean)', [
      `${targetSchema}.${sequence.sequence_name}`,
      value,
      sourceValue.rows[0]!.is_called || maxValue > 0,
    ]);
  }
}

async function emptyTarget(schema: string): Promise<void> {
  for (const table of await listTables(schema)) {
    const result = await pool.query<{ count: string }>(
      `select count(*)::text as count from ${qualified(schema, table)}`,
    );
    if (result.rows[0]!.count !== '0') {
      throw new Error(`Target table ${table} is not empty; refusing to merge or overwrite rows`);
    }
  }
}

/** Migration 004 inserts these three catalog rows into every new target. */
async function removeOnlyFreshPlanSeeds(schema: string): Promise<void> {
  const result = await pool.query<{ codes: string[] | null }>(
    `select array_agg(code order by code) as codes from ${qualified(schema, 'plan_definitions')}`,
  );
  const codes = result.rows[0]?.codes ?? [];
  if (JSON.stringify(codes) !== JSON.stringify(['growth', 'listed', 'portfolio'])) {
    throw new Error('Target plan catalog contains unexpected data; refusing to replace it');
  }
  await pool.query(`delete from ${qualified(schema, 'plan_definitions')}`);
}

async function sourceUploadsExist(schema: string, root: string): Promise<string[]> {
  const keys = await referencedUploads(schema);
  if (keys.length) await realpath(root);
  const rootReal = keys.length ? await realpath(root) : root;
  for (const key of keys) {
    const file = safeUploadPath(root, key);
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink()) {
      throw new Error('Upload reference is not a regular file; copy stopped');
    }
    const actual = await realpath(file);
    if (!actual.startsWith(`${rootReal}${path.sep}`)) {
      throw new Error('Upload reference resolves outside the source directory; copy stopped');
    }
  }
  return keys;
}

async function copyRows(
  sourceSchema: string,
  targetSchema: string,
  verifyFiles: () => Promise<void>,
): Promise<string[]> {
  const sourceTables = await listTables(sourceSchema);
  const targetTables = new Set(await listTables(targetSchema));
  const missing = sourceTables.filter((table) => !targetTables.has(table));
  if (missing.length) throw new Error(`Target schema is missing source tables: ${missing.join(', ')}`);
  const ordered = orderTables(sourceTables, await foreignKeyEdges(sourceSchema));
  const client = await pool.connect();
  const copied: string[] = [];
  try {
    await client.query('begin');
    await client.query("select pg_advisory_xact_lock(hashtext('findnearpg.schema-copy'))");
    for (const table of ordered) {
      const sourceColumns = await tableColumns(sourceSchema, table);
      const targetColumns = await tableColumns(targetSchema, table);
      const targetByName = new Map(targetColumns.map((column) => [column.column_name, column]));
      const sourceByName = new Map(sourceColumns.map((column) => [column.column_name, column]));
      for (const source of sourceColumns) {
        const target = targetByName.get(source.column_name);
        if (!target) throw new Error(`Target table ${table} is missing source column ${source.column_name}`);
        if (source.udt_name !== target.udt_name || source.data_type !== target.data_type) {
          throw new Error(`Column type mismatch for ${table}.${source.column_name}; copy stopped`);
        }
      }
      for (const target of targetColumns) {
        if (sourceByName.has(target.column_name) || target.is_generated !== 'NEVER') continue;
        if (target.is_nullable === 'NO' && target.column_default === null && target.is_identity === 'NO') {
          throw new Error(`New required column ${table}.${target.column_name} has no copy default`);
        }
      }
      const columns = sourceColumns.filter((column) => column.is_generated === 'NEVER');
      const names = columns.map((column) => quote(column.column_name)).join(', ');
      const hasIdentity = columns.some((column) => column.is_identity === 'YES');
      await client.query(
        `insert into ${qualified(targetSchema, table)} (${names})
         ${hasIdentity ? 'overriding system value' : ''}
         select ${names} from ${qualified(sourceSchema, table)}`,
      );
      const count = await client.query<{ source: string; target: string }>(
        `select
          (select count(*)::text from ${qualified(sourceSchema, table)}) as source,
          (select count(*)::text from ${qualified(targetSchema, table)}) as target`,
      );
      if (count.rows[0]!.source !== count.rows[0]!.target) {
        throw new Error(`Row-count mismatch after copying ${table}`);
      }
      const differences = await client.query<{ count: string }>(
        `select count(*)::text as count from (
           (select ${names} from ${qualified(sourceSchema, table)}
            except all select ${names} from ${qualified(targetSchema, table)})
           union all
           (select ${names} from ${qualified(targetSchema, table)}
            except all select ${names} from ${qualified(sourceSchema, table)})
         ) differences`,
      );
      if (differences.rows[0]!.count !== '0') {
        throw new Error(`Row-content mismatch after copying ${table}`);
      }
      const pk = await primaryKeyColumns(sourceSchema, table);
      if (pk.length) {
        const keys = pk.map(quote).join(', ');
        const missingIds = await client.query<{ count: string }>(
          `select count(*)::text as count from (
             (select ${keys} from ${qualified(sourceSchema, table)}
              except all select ${keys} from ${qualified(targetSchema, table)})
             union all
             (select ${keys} from ${qualified(targetSchema, table)}
              except all select ${keys} from ${qualified(sourceSchema, table)})
           ) id_differences`,
        );
        if (missingIds.rows[0]!.count !== '0') {
          throw new Error(`Primary-key mismatch after copying ${table}`);
        }
      }
      copied.push(`${table}:${count.rows[0]!.source}`);
    }
    await syncSequences(client, sourceSchema, targetSchema);
    await client.query('set constraints all immediate');
    const invalid = await client.query<{ count: string }>(
      `select count(*)::text as count from pg_constraint c
       join pg_class t on t.oid = c.conrelid
       join pg_namespace n on n.oid = t.relnamespace
       where c.contype = 'f' and n.nspname = $1 and not c.convalidated`,
      [targetSchema],
    );
    if (invalid.rows[0]!.count !== '0') throw new Error('Target contains an unvalidated foreign key');
    await verifyFiles();
    await client.query('commit');
    return copied;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const source = process.argv.find((arg) => arg.startsWith('--from='))?.slice('--from='.length) ?? '';
  const target = process.argv.find((arg) => arg.startsWith('--to='))?.slice('--to='.length) ?? '';
  const apply = process.argv.includes('--apply');
  if (!['public', 'findnearpg'].includes(source) || !['public', 'findnearpg'].includes(target) || source === target) {
    throw new Error('Specify distinct --from=public|findnearpg and --to=public|findnearpg schemas');
  }
  if (config.appEnv === 'production') throw new Error('Schema copy is disabled in production; rehearse and use an approved DBA runbook');
  if (config.database.schema !== target) throw new Error('DATABASE_SCHEMA must match the explicit --to schema');
  if (process.env.DATABASE_SCHEMA_COPY_CONFIRM !== `${source}->${target}`) {
    throw new Error(`Set DATABASE_SCHEMA_COPY_CONFIRM=${source}->${target} only after backup and review`);
  }
  const sourceRoot = path.resolve(process.env.SOURCE_UPLOAD_DIR ?? config.uploadDir);
  const targetRoot = path.resolve(process.env.TARGET_UPLOAD_DIR ?? config.uploadDir);
  const sourceTables = await listTables(source);
  if (!sourceTables.length) throw new Error(`Source schema ${source} has no application tables`);
  if (!apply) {
    console.log(`Plan only: ${source} -> empty ${target}; ${sourceTables.length} tables; no rows or files copied. Add --apply after backup.`);
    return;
  }

  await emptyTarget(target);
  const uploadKeys = await sourceUploadsExist(source, sourceRoot);
  await migrate({ allowPublicSource: source === 'public' && target === 'findnearpg' });
  await removeOnlyFreshPlanSeeds(target);
  await emptyTarget(target);
  const { hashes } = await copyAndVerifyUploads(uploadKeys, sourceRoot, targetRoot);
  const tables = await copyRows(source, target, async () => {
    for (const [key, expected] of hashes) {
      const targetFile = safeUploadPath(targetRoot, key);
      if ((await digest(targetFile)) !== expected) throw new Error(`Upload hash mismatch after copy for ${key}`);
    }
  });
  console.log(`Verified ${tables.length} tables: ${tables.join(', ')}`);
  console.log(`Verified ${uploadKeys.length} referenced uploads by SHA-256.`);
  console.log('Source schema and rows were left unchanged. Keep the source as the rollback target until cutover is approved.');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main();
  } catch (error) {
    console.error('Schema copy stopped:', (error as Error).message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
