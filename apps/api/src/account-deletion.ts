import path from 'node:path';
import { adminQuery } from './db.js';
import { assertSafePhotoKey, type PhotoStorage } from './photo-services.js';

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

async function removeReferencedFiles(references: string[], photoStorage: PhotoStorage): Promise<void> {
  for (const reference of references) {
    assertSafePhotoKey(reference);
    await photoStorage.delete(reference);
  }
}

export async function completeAccountDeletionJob(id: string, photoStorage: PhotoStorage): Promise<boolean> {
  const rows = await adminQuery<{ file_paths: string[]; status: 'pending' | 'completed' }>(
    'select file_paths, status from account_deletion_jobs where id = ?1',
    [id],
  );
  const job = rows[0];
  if (!job) return false;
  if (job.status === 'completed') return true;
  try {
    await removeReferencedFiles(job.file_paths, photoStorage);
    await adminQuery(
      `update account_deletion_jobs set status = 'completed', completed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       where id = ?1 and status = 'pending'`,
      [id],
    );
    return true;
  } catch {
    await adminQuery('update account_deletion_jobs set attempts = attempts + 1 where id = ?1', [id]);
    return false;
  }
}

export async function retryPendingAccountDeletions(photoStorage: PhotoStorage): Promise<void> {
  const rows = await adminQuery<{ id: string }>(
    `select id from account_deletion_jobs where status = 'pending'
     order by created_at asc limit 15`,
  );
  for (const row of rows) await completeAccountDeletionJob(row.id, photoStorage);
}

export async function accountDeletionStatus(id: string): Promise<'pending' | 'completed' | null> {
  const rows = await adminQuery<{ status: 'pending' | 'completed' }>(
    'select status from account_deletion_jobs where id = ?1',
    [id],
  );
  return rows[0]?.status ?? null;
}
