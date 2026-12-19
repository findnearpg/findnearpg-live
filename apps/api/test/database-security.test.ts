import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readOnly } from '../src/security-catalog.js';
import type { Finding } from '../src/database-security.js';

// setup-env and reset-db require a disposable findnearpg_test on loopback.
// Cluster-wide membership changes apply only to these fresh test identities.
const nonce = randomBytes(8).toString('hex');
const runtime = 'request_' + nonce;
const reader = 'reader_' + nonce;
const group = 'extra_' + nonce;
const created: string[] = [];
function login(name: string) {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  url.username = name;
  url.password = randomBytes(24).toString('hex');
  return url;
}
const runtimeUrl = login(runtime);
const readerUrl = login(reader);
const owner = decodeURIComponent(new URL(process.env.TEST_DATABASE_URL!).username);
let db: typeof import('../src/db.js');

beforeAll(async () => {
  vi.stubEnv('APP_DATABASE_URL', runtimeUrl.toString());
  vi.stubEnv('SECURITY_OWNER_ROLE', owner);
  db = await import('../src/db.js');
  const { resetTestDatabase } = await import('./reset-db.js');
  await resetTestDatabase();
  for (const url of [runtimeUrl, readerUrl]) {
    try {
      await db.adminQuery(`create role ${url.username} login password '${url.password}'`);
      created.push(url.username);
    } catch {
      throw new Error('Unable to provision disposable test identity');
    }
  }
  await db.adminQuery(`create role ${group} nologin`);
  created.push(group);
  await db.adminQuery(`grant findnearpg_runtime to ${runtime}`);
});

afterAll(async () => {
  try {
    for (const name of created.reverse()) await db.adminQuery(`drop role ${name}`);
  } finally {
    vi.unstubAllEnvs();
    await db?.closePool();
  }
});

function command(mode: 'verify' | 'monitor', exit: number, overrides: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/database-security.ts', mode, '--json'], {
    cwd: path.resolve(import.meta.dirname, '..'), encoding: 'utf8', windowsHide: true, timeout: 15000,
    env: {
      APP_ENV: 'local',
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP,
      SECURITY_DATABASE_URL: readerUrl.toString(), SECURITY_RUNTIME_ROLE: runtime,
      SECURITY_EXPECTED_HOST: readerUrl.hostname, SECURITY_EXPECTED_DATABASE: 'findnearpg_test',
      SECURITY_READER_ROLE: reader, SECURITY_OWNER_ROLE: owner, DATABASE_SCHEMA: 'findnearpg',
      ...overrides,
    },
  });
  expect(result.status).toBe(exit);
  expect(result.stderr.length).toBe(0);
  expect([readerUrl.password, runtimeUrl.password, 'postgresql:', 'redaction-marker', nonce]
    .some(v => result.stdout.includes(v))).toBe(false);
  const record = JSON.parse(result.stdout) as {
    detectedAt: string; status: string; operation: string; findings: Finding[];
    matched?: { profile: string };
  };
  expect(record.operation).toBe(mode);
  expect(Number.isFinite(Date.parse(record.detectedAt))).toBe(true);
  expect(record.status).toBe(['pass', 'blocked', 'unavailable'][exit]);
  expect(record.findings.length === 0).toBe(exit === 0);
  if (exit === 0) {
    expect(record.matched).toMatchObject({ schema: 'findnearpg', tables: 19, policies: 34,
      routines: 32, definers: 24, triggers: 10 });
    expect(record.matched?.profile).toMatch(/^[a-f0-9]{64}$/);
  } else {
    expect(record.matched).toBeUndefined();
  }
  for (const f of record.findings) {
    expect(f.severity).toBe('high');
    for (const value of [f.object, f.expected, f.observed, f.remediation]) expect(value).toBeTruthy();
  }
  return record.findings.map(f => f.category);
}

it('accepts the pristine migrated schema and independent reader', async () => {
  await db.verifyDatabaseBoundaries();
  command('verify', 0);
  command('monitor', 0);
});

const predicate = 'using (tenant_id = current_app_user())';
const cases = [
  ['D01', 'email_privacy', `grant select(email) on app_users to ${runtime}`,
    `revoke select(email) on app_users from ${runtime}`],
  ['D02', 'public_execute', 'grant execute on function review_listing_content() to public',
    'revoke execute on function review_listing_content() from public'],
  ['D03', 'admin_option', `grant findnearpg_runtime to ${runtime} with admin option`,
    `revoke admin option for findnearpg_runtime from ${runtime}`],
  ['D04', 'rls', 'alter table shortlists disable row level security',
    'alter table shortlists enable row level security'],
  ['D05', 'schema_create', 'grant create on schema findnearpg to findnearpg_runtime',
    'revoke create on schema findnearpg from findnearpg_runtime'],
  ['D06', 'definer', `create function drift_${nonce}() returns integer language sql
    security definer set search_path=findnearpg,pg_temp as 'select 1'`, `drop function drift_${nonce}()`],
  ['D07', 'role_membership', `grant ${group} to ${runtime}`, `revoke ${group} from ${runtime}`],
  ['D08', 'policy', 'drop policy shortlists_own on shortlists',
    'create policy shortlists_own on shortlists for select ' + predicate],
  ['D09', 'email_privacy', 'grant select(email) on app_users to findnearpg_runtime',
    'revoke select(email) on app_users from findnearpg_runtime'],
  ['D10', 'email_privacy', 'grant select(email) on app_users to public',
    'revoke select(email) on app_users from public'],
  ['D11', 'execute', 'grant execute on function fn_notify(uuid,text,text,text,text,uuid) to findnearpg_api',
    'revoke execute on function fn_notify(uuid,text,text,text,text,uuid) from findnearpg_api'],
  ['D12', 'search_path', 'alter function fn_delete_my_account() set search_path=public',
    'alter function fn_delete_my_account() set search_path=findnearpg,pg_temp'],
  ['D13', 'policy', 'alter policy shortlists_own on shortlists using (false)',
    'alter policy shortlists_own on shortlists ' + predicate],
  ['D14', 'table_acl', `grant select on rate_limit_buckets to ${runtime}`,
    `revoke select on rate_limit_buckets from ${runtime}`],
  ['D15', 'trigger', 'alter table app_users disable trigger app_users_guard',
    'alter table app_users enable trigger app_users_guard'],
  ['D16', 'owner', `alter function fn_my_bookings() owner to ${group}`,
    'alter function fn_my_bookings() owner to current_user'],
  ['D17', 'role_privilege', `grant temporary on database findnearpg_test to ${runtime}`,
    `revoke temporary on database findnearpg_test from ${runtime}`],
  ['D18', 'routine', 'alter function fn_require_admin() cost 101',
    'alter function fn_require_admin() cost 100'],
  ['D19', 'routine', 'alter function guard_user_update() reset search_path',
    'alter function guard_user_update() set search_path=findnearpg,pg_temp'],
] as const;

it.each(cases)('%s rejects %s and verifies restoration', async (id, category, change, restore) => {
  await db.adminQuery(change);
  let detected: string[];
  try {
    detected = command('verify', 1);
    expect(detected).toContain(category);
    expect(command('monitor', 1)).toEqual(detected);
    await expect(db.verifyDatabaseBoundaries()).rejects.toMatchObject({
      findings: expect.arrayContaining([expect.objectContaining({ category })]),
    });
  } finally {
    await db.adminQuery(restore);
  }
  command('verify', 0);
  await db.verifyDatabaseBoundaries();
  console.log('SECURITY_CASE', id, [...new Set(detected)].sort().join(','), 'verify=1 monitor=1 startup=blocked restored=0');
});

it('enforces a read-only transaction and denies the reader access to app data', async () => {
  const client = new Client({ connectionString: readerUrl.toString() });
  await client.connect();
  try {
    await expect(client.query('select email from findnearpg.app_users limit 0')).rejects.toMatchObject({ code: '42501' });
    await expect(client.query(`grant usage on schema findnearpg to ${reader}`)).rejects.toMatchObject({ code: '42501' });
    await expect(readOnly(client, () => client.query(`grant usage on schema findnearpg to ${reader}`)))
      .rejects.toMatchObject({ code: '25006' });
    command('monitor', 0);
  } finally {
    await client.end();
  }
});

it('rejects reader membership, identity reuse and an incorrect runtime identity', async () => {
  await db.adminQuery(`grant ${group} to ${reader}`);
  try {
    expect(command('verify', 1)).toContain('reader');
  } finally {
    await db.adminQuery(`revoke ${group} from ${reader}`);
  }
  expect(command('verify', 1, { SECURITY_DATABASE_URL: runtimeUrl.toString(),
    SECURITY_READER_ROLE: runtime })).toContain('identity');
  expect(command('monitor', 1, { SECURITY_RUNTIME_ROLE: group })).toContain('role_membership');
  command('verify', 0);
});

it('detects a changed definer body even with the same signature, owner, ACL and search path', async () => {
  const [row] = await db.adminQuery<{ source: string }>(
    "select pg_get_functiondef('findnearpg.fn_rate_limit_cleanup()'::regprocedure) as source",
  );
  const source = row!.source;
  const changed = source.replace('limit 5000', 'limit 4999');
  expect(changed !== source).toBe(true);
  await db.adminQuery(changed);
  try {
    expect(command('verify', 1)).toContain('routine');
    expect(command('monitor', 1)).toContain('routine');
    await expect(db.verifyDatabaseBoundaries()).rejects.toMatchObject({
      findings: expect.arrayContaining([expect.objectContaining({ category: 'routine' })]),
    });
  } finally {
    await db.adminQuery(source);
  }
  command('verify', 0);
  await db.verifyDatabaseBoundaries();
});

it('fails closed without printing connection details', () => {
  expect(command('verify', 2, { APP_ENV: 'production' })).toContain('unavailable');
  expect(command('verify', 2, { SECURITY_DATABASE_URL: 'redaction-marker' })).toContain('unavailable');
  expect(command('monitor', 2, { SECURITY_EXPECTED_DATABASE: 'redaction-marker' })).toContain('unavailable');
});

it('startup independently verifies the protected migration ledger', async () => {
  const name = '011_deletion_job_user_index.sql';
  await db.adminQuery('update schema_migrations set name=$1 where name=$2', ['unexpected', name]);
  try {
    await expect(db.verifyDatabaseBoundaries()).rejects.toMatchObject({
      findings: expect.arrayContaining([expect.objectContaining({ category: 'ledger' })]),
    });
  } finally {
    await db.adminQuery('update schema_migrations set name=$1 where name=$2', [name, 'unexpected']);
  }
  await db.verifyDatabaseBoundaries();
});
