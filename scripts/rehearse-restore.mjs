// Rehearse a paired backup on the fresh, quiescent browser fixture before E2E.
// A dedicated disposable cluster is required. Nothing here accepts a hosted URL.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from 'pg';

const env = process.env;
const source = new URL(env.DATABASE_URL);
const runtime = new URL(env.APP_DATABASE_URL);
if (env.APP_ENV !== 'local' || env.E2E_DISPOSABLE !== '1' || env.DATABASE_SCHEMA !== 'findnearpg' ||
    !path.isAbsolute(env.UPLOAD_DIR ?? '') || source.host !== runtime.host || source.username === runtime.username ||
    [source, runtime].some(url => !['postgres:', 'postgresql:'].includes(url.protocol) ||
      url.hostname !== '127.0.0.1' || !url.port || !url.username || url.search || url.hash ||
      url.pathname !== '/findnearpg_browser')) throw new Error('Requires the isolated loopback browser fixture');

const target = 'findnearpg_restore_' + randomBytes(8).toString('hex');
const clients = [];
async function connect(url, database) {
  const client = new Client({ host: url.hostname, port: Number(url.port), user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password), database, connectionTimeoutMillis: 5000, query_timeout: 15000 });
  clients.push(client);
  await client.connect();
  return client;
}
const container = env.FIXTURE_PG_CONTAINER;
if (container && (env.GITHUB_ACTIONS !== 'true' || !/^[a-f0-9]{64}$/.test(container) ||
    source.port !== '5432' || source.username !== 'postgres' || source.password)) {
  throw new Error('Expected the isolated CI PostgreSQL service');
}
function command(program, args, input = 'ignore', output = 'pipe') {
  const result = spawnSync(container ? 'docker' : program, container
    ? ['exec', '-i', '-e', 'PGHOST=127.0.0.1', '-e', 'PGUSER=postgres', container, program, ...args] : args, {
    windowsHide: true, timeout: 60000, stdio: [input, output, 'ignore'],
    env: { PATH: env.PATH, SystemRoot: env.SystemRoot, TEMP: env.TEMP, PGHOST: source.hostname,
      PGPORT: source.port, PGUSER: decodeURIComponent(source.username),
      PGPASSWORD: decodeURIComponent(source.password), PGCONNECT_TIMEOUT: '5' },
  });
  if (result.status !== 0) throw new Error(program + ' failed on the disposable database');
  return result.stdout?.toString();
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function fingerprint(db) {
  const { rows } = await db.query("select tablename from pg_tables where schemaname='findnearpg' order by tablename");
  const tables = {};
  for (const { tablename } of rows) {
    if (!/^[a-z_]+$/.test(tablename)) throw new Error('Unexpected table');
    const result = await db.query(`select to_jsonb(r)::text as value from findnearpg."${tablename}" r order by 1`);
    tables[tablename] = hash(JSON.stringify(result.rows));
  }
  return tables;
}
const work = await mkdtemp(path.join(tmpdir(), 'fnpg-fixture-'));
const started = Date.now();
try {
  const original = await connect(source, 'findnearpg_browser');
  const { rows: [version] } = await original.query("select current_setting('server_version_num')::int / 10000 as major");
  for (const program of ['pg_dump', 'pg_restore']) {
    const major = Number(command(program, ['--version'])?.match(/PostgreSQL\) (\d+)\./)?.[1]);
    if (major !== version.major) throw new Error(`Use ${program} major ${version.major} to match the fixture server`);
  }
  const { rows: [fixture] } = await original.query(`
    select count(*)::int as listings, bool_and(is_demo) as demos,
      count(*) filter (where status = 'approved' and archived_at is null)::int as approved,
      (select bool_and(lower(email) like '%@findnearpg.test') from findnearpg.app_users) as test_users
    from findnearpg.properties`);
  if (!fixture.demos || !fixture.test_users || !fixture.approved || fixture.listings === fixture.approved) {
    throw new Error('Expected fresh demo accounts, published and unpublished listings');
  }
  const before = await fingerprint(original);
  const dump = path.join(work, 'fixture.dump');
  const backupFd = openSync(dump, 'wx', 0o600);
  try { command('pg_dump', ['-w', '-Fc', '-d', 'findnearpg_browser'], 'ignore', backupFd); }
  finally { closeSync(backupFd); }
  const uploads = await realpath(env.UPLOAD_DIR);
  const { rows: files } = await original.query(`select storage_path from findnearpg.property_photos
    union select storage_path from findnearpg.owner_documents where storage_path is not null`);
  if (!files.length) throw new Error('Expected seeded photos');
  const snapshots = new Map();
  for (const { storage_path: key } of files) {
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|webp|png)$/.test(key)) throw new Error('Invalid fixture path');
    const file = path.join(uploads, key);
    if (await realpath(file) !== file) throw new Error('Unexpected linked upload');
    const backup = path.join(work, 'backup', key);
    await mkdir(path.dirname(backup), { recursive: true });
    await copyFile(file, backup);
    snapshots.set(key, hash(await readFile(file)));
  }
  await original.query('create database ' + target + ' template template0');
  await original.query('revoke temporary on database ' + target + ' from public');
  const restoreFd = openSync(dump, 'r');
  try { command('pg_restore', ['-w', '--exit-on-error', '-d', target], restoreFd); }
  finally { closeSync(restoreFd); }
  const restored = await connect(source, target);
  if (JSON.stringify(before) !== JSON.stringify(await fingerprint(restored))) throw new Error('Database content mismatch');
  for (const [key, digest] of snapshots) {
    const copy = path.join(work, 'restored', key);
    await mkdir(path.dirname(copy), { recursive: true });
    await copyFile(path.join(work, 'backup', key), copy);
    if (hash(await readFile(copy)) !== digest) throw new Error('Restored file mismatch');
  }
  const reader = await connect(runtime, target);
  await reader.query('set role findnearpg_api');
  const { rows: [visibility] } = await reader.query(`select count(*)::int as visible,
    bool_and(status = 'approved' and archived_at is null) as valid from findnearpg.properties`);
  if (!visibility.valid || visibility.visible !== fixture.approved) throw new Error('Restored visibility mismatch');
  console.log(JSON.stringify({ result: 'pass', scope: 'disposable browser fixture', tables: Object.keys(before).length,
    postgresMajor: version.major, files: files.length, visible: visibility.visible,
    dumpSHA256: hash(await readFile(dump)), elapsedMs: Date.now() - started }));
} finally {
  await Promise.allSettled(clients.map(client => client.end()));
  await rm(work, { recursive: true, force: true });
  // The target database expires with the disposable cluster. Never drop a pre-existing database.
}
