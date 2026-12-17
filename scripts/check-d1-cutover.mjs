import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const databaseId = process.env.FINDNEARPG_D1_ID?.trim();
if (!databaseId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(databaseId)) {
  throw new Error('Set FINDNEARPG_D1_ID to the approved D1 database UUID.');
}

const sql = `
select
  (select count(*) from app_users where role = 'admin') as admins,
  (select count(*) from properties where status = 'approved' and archived_at is null and is_demo = 0) as published_listings,
  (select count(*) from plan_definitions) as plans;
select sql from sqlite_schema where sql is not null and name not like 'sqlite_%'
  and name not glob '_cf_*' and name <> 'd1_migrations' order by name;
`;

const cliArgs = ['d1', 'query', databaseId, '--sql', sql];
const result = process.platform === 'win32'
  ? spawnSync('powershell.exe', [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand',
    Buffer.from(
      `$ErrorActionPreference = 'Stop'; $query = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(sql).toString('base64')}')); & cf d1 query '${databaseId}' --sql $query; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`,
      'utf16le',
    ).toString('base64'),
  ], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  })
  : spawnSync(path.resolve(import.meta.dirname, '../node_modules/.bin/cf'), cliArgs, {
  encoding: 'utf8',
  maxBuffer: 4 * 1024 * 1024,
  windowsHide: true,
  });
if (result.error || result.status !== 0) {
  throw new Error('Could not read the D1 release target. No Workers were changed.');
}

let queries;
try {
  queries = JSON.parse(result.stdout);
} catch {
  throw new Error('D1 returned an unexpected preflight response. No Workers were changed.');
}
const counts = queries?.[0]?.results?.[0];
const schemaRows = queries?.[1]?.results;
if (!counts || !Array.isArray(schemaRows) || schemaRows.some(row => typeof row.sql !== 'string')) {
  throw new Error('D1 is missing the expected schema. No Workers were changed.');
}

const expected = readFileSync(new URL('../apps/api/src/schema-digest.ts', import.meta.url), 'utf8')
  .match(/schemaDigest\s*=\s*'([0-9a-f]{64})'/)?.[1];
const actual = createHash('sha256')
  .update(schemaRows.map(row => row.sql.trim().replace(/\s+/g, ' ')).join('\n'))
  .digest('hex');
if (!expected || actual !== expected) {
  throw new Error('D1 schema does not match this API revision. No Workers were changed.');
}
if (Number(counts.plans) !== 3) {
  throw new Error('D1 plan definitions are incomplete. No Workers were changed.');
}
if (Number(counts.admins) < 1 || Number(counts.published_listings) < 1) {
  throw new Error('Provision an administrator and approved non-demo listings before cutover. No Workers were changed.');
}

console.log(`D1 cutover preflight passed: schema matches; admins=${counts.admins}; published listings=${counts.published_listings}.`);
