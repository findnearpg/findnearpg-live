import { lstat, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { adminQuery } from './db.js';

export function resolveAccountUpload(root: string, storagePath: string): string {
  if (storagePath.includes('\\') || storagePath.startsWith('/')) {
    throw new Error('Unsafe account upload reference');
  }
  const [directory, file, ...extra] = storagePath.split('/');
  if (
    extra.length || !directory || !/^[a-f\d-]{36}$/i.test(directory) ||
    !file || !/^[a-f\d-]{36}\.(?:jpg|jpeg|png|webp)$/i.test(file)
  ) {
    throw new Error('Unsafe account upload reference');
  }
  const absolute = path.resolve(root, directory, file);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Account upload escaped its storage directory');
  }
  return absolute;
}

async function removeReferencedFiles(references: string[]): Promise<void> {
  if (!references.length) return;
  const root = await realpath(config.uploadDir);
  for (const reference of references) {
    const absolute = resolveAccountUpload(root, reference);
    try {
      const info = await lstat(absolute);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('Unexpected account upload type');
      const actual = await realpath(absolute);
      if (!actual.startsWith(`${root}${path.sep}`)) throw new Error('Account upload escaped storage');
      await unlink(actual);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
  }
}

export async function completeAccountDeletionJob(id: string): Promise<boolean> {
  const rows = await adminQuery<{ file_paths: string[]; status: 'pending' | 'completed' }>(
    'select file_paths, status from account_deletion_jobs where id = $1',
    [id],
  );
  const job = rows[0];
  if (!job) return false;
  if (job.status === 'completed') return true;
  try {
    await removeReferencedFiles(job.file_paths);
    await adminQuery(
      `update account_deletion_jobs set status = 'completed', completed_at = now()
       where id = $1 and status = 'pending'`,
      [id],
    );
    return true;
  } catch {
    await adminQuery('update account_deletion_jobs set attempts = attempts + 1 where id = $1', [id]);
    return false;
  }
}

export async function retryPendingAccountDeletions(): Promise<void> {
  const rows = await adminQuery<{ id: string }>(
    `select id from account_deletion_jobs where status = 'pending'
     order by created_at asc limit 25`,
  );
  for (const row of rows) await completeAccountDeletionJob(row.id);
}

export async function accountDeletionStatus(id: string): Promise<'pending' | 'completed' | null> {
  const rows = await adminQuery<{ status: 'pending' | 'completed' }>(
    'select status from account_deletion_jobs where id = $1',
    [id],
  );
  return rows[0]?.status ?? null;
}
