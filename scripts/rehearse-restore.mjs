// Rehearse a paired backup on the fresh, quiescent browser fixture before E2E.
// A dedicated disposable SQLite file is required. Nothing here accepts a hosted URL.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const env = process.env;
if (env.APP_ENV !== 'local' || env.E2E_DISPOSABLE !== '1' ||
    !path.isAbsolute(env.UPLOAD_DIR ?? '') || !path.isAbsolute(env.LOCAL_D1_FILE ?? '') ||
    path.basename(env.LOCAL_D1_FILE) !== 'findnearpg_browser.sqlite') throw new Error('Requires an isolated browser fixture');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function fingerprint(db) {
  if (db.prepare('pragma foreign_key_check').all().length || db.prepare('pragma integrity_check').get().integrity_check !== 'ok') {
    throw new Error('Invalid fixture database');
  }
  const tables = {};
  for (const { name } of db.prepare("select name from sqlite_schema where type = 'table' order by name").all()) {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Unexpected table');
    tables[name] = hash(JSON.stringify(db.prepare(`select * from "${name}" order by rowid`).all()));
  }
  return tables;
}
const work = await mkdtemp(path.join(tmpdir(), 'fnpg-fixture-'));
const started = Date.now();
const original = new DatabaseSync(env.LOCAL_D1_FILE, { readOnly: true });
let restored;
try {
  const fixture = original.prepare(`select count(*) as listings, min(is_demo) as demos,
    count(*) filter (where status = 'approved' and archived_at is null) as approved,
    (select min(lower(email) like '%@findnearpg.test') from app_users) as test_users from properties`).get();
  if (!fixture.demos || !fixture.test_users || !fixture.approved || fixture.listings === fixture.approved) {
    throw new Error('Expected fresh demo accounts, published and unpublished listings');
  }
  const before = fingerprint(original);
  const dump = path.join(work, 'fixture.sqlite');
  original.prepare('vacuum into ?').run(dump);
  const uploads = await realpath(env.UPLOAD_DIR);
  const files = original.prepare(`select storage_path from property_photos
    union select storage_path from owner_documents where storage_path is not null`).all();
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
  const target = path.join(work, 'restored.sqlite');
  await copyFile(dump, target);
  restored = new DatabaseSync(target, { readOnly: true });
  if (JSON.stringify(before) !== JSON.stringify(fingerprint(restored))) throw new Error('Database content mismatch');
  for (const [key, digest] of snapshots) {
    const copy = path.join(work, 'restored', key);
    await mkdir(path.dirname(copy), { recursive: true });
    await copyFile(path.join(work, 'backup', key), copy);
    if (hash(await readFile(copy)) !== digest) throw new Error('Restored file mismatch');
  }
  const visibility = restored.prepare("select count(*) as visible from properties where status = 'approved' and archived_at is null").get();
  if (visibility.visible !== fixture.approved) throw new Error('Restored visibility mismatch');
  console.log(JSON.stringify({ result: 'pass', scope: 'disposable browser fixture', tables: Object.keys(before).length,
    files: files.length, visible: visibility.visible,
    dumpSHA256: hash(await readFile(dump)), elapsedMs: Date.now() - started }));
} finally {
  original.close();
  restored?.close();
  await rm(work, { recursive: true, force: true });
}
