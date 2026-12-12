import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readdir, realpath, rename } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { config } from '../src/config.js';
import { closePool, pool } from '../src/db.js';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const graceMs = 24 * 60 * 60 * 1000;

// Offline maintenance only. Never purge data or follow directory links.
export async function reconcileUploads(root: string, approvedPlan?: string) {
  if (config.appEnv === 'production') throw new Error('Production reconciliation disabled');
  const base = await realpath(root);
  const db = await pool.connect();
  try {
    await db.query('begin');
    if (approvedPlan) {
      // Fail if a writer is active, and block reference changes until the move finishes.
      await db.query('lock table property_photos, owner_documents, account_deletion_jobs in share mode nowait');
    }
    await db.query('set local row_security = off');
    const { rows } = await db.query<{ ref: string }>(
      'select storage_path as ref from property_photos union all ' +
      'select storage_path from owner_documents where storage_path is not null union all ' +
      "select unnest(file_paths) from account_deletion_jobs where status = 'pending'",
    );
    const keep = new Set(rows.map(({ ref }) => ref.replaceAll('\\', '/').toLowerCase()));
    const candidates: { ref: string; size: number; mtime: number }[] = [];
    const cutoff = Date.now() - graceMs;
    for (const dir of await readdir(base, { withFileTypes: true })) {
      if (!dir.isDirectory() || dir.isSymbolicLink() || !uuid.test(dir.name)) continue;
      const folder = path.join(base, dir.name);
      if (await realpath(folder) !== folder) continue;
      for (const file of await readdir(folder, { withFileTypes: true })) {
        if (!file.isFile() || file.isSymbolicLink() || !uuid.test(path.parse(file.name).name) ||
            !/^\.(jpg|jpeg|png|webp)$/.test(path.extname(file.name))) continue;
        const ref = dir.name + '/' + file.name;
        if (keep.has(ref)) continue;
        const info = await lstat(path.join(base, ref));
        if (info.isFile() && info.nlink === 1 && info.mtimeMs < cutoff) {
          candidates.push({ ref, size: info.size, mtime: info.mtimeMs });
        }
      }
    }
    candidates.sort((a, b) => a.ref.localeCompare(b.ref));
    const { rows: [identity] } = await db.query('select current_database(), current_schema(), inet_server_addr(), inet_server_port()');
    const plan = createHash('sha256').update(JSON.stringify([identity, base, candidates])).digest('hex');
    let quarantine: string | undefined;
    if (approvedPlan) {
      if (approvedPlan !== plan) throw new Error('Plan changed');
      if (candidates.length) quarantine = await mkdtemp(path.join(base, '.quarantine-'));
      for (const { ref, size, mtime } of candidates) {
        const source = path.join(base, ref);
        const info = await lstat(source);
        if (!info.isFile() || info.nlink !== 1 || info.mtimeMs !== mtime || info.size !== size ||
            await realpath(source) !== source) throw new Error('File changed');
        const target = path.join(quarantine!, ref);
        await mkdir(path.dirname(target), { recursive: true });
        await rename(source, target);
      }
    }
    return { count: candidates.length, plan, quarantine: quarantine && path.basename(quarantine) };
  } finally {
    try {
      await db.query('rollback');
    } finally {
      db.release();
    }
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 1 || !/^--quarantine=[a-f0-9]{64}$/.test(args[0]!))) {
      throw new Error('Expected a plan digest');
    }
    console.log(await reconcileUploads(config.uploadDir, args[0]?.slice('--quarantine='.length)));
  } catch {
    console.error('Reconciliation stopped. Inspect any .quarantine-* directories before retrying.');
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
