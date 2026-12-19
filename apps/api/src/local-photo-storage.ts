import { lstat, mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertSafePhotoKey, type PhotoStorage } from './photo-services.js';

/** Local, operator-owned directory. Never mount this tree as static assets. */
export async function localPhotoStorage(directory: string): Promise<PhotoStorage> {
  if (!path.isAbsolute(directory)) throw new Error('LOCAL_UPLOAD_DIR must be absolute');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const root = await realpath(directory);
  const web = path.resolve(import.meta.dirname, '../../mobile');
  if (root === web || root.startsWith(web + path.sep)) throw new Error('Keep photos outside the app');

  async function target(key: string, create = false) {
    assertSafePhotoKey(key);
    const file = path.join(root, key);
    const parent = path.dirname(file);
    if (create) await mkdir(parent, { recursive: true, mode: 0o700 });
    if ((await lstat(parent)).isSymbolicLink() || path.dirname(await realpath(parent)) !== root) {
      throw new Error('Unsafe photo directory');
    }
    if (!create) {
      const entry = await lstat(file);
      if (!entry.isFile() || entry.nlink !== 1) throw new Error('Unsafe photo file');
    }
    return file;
  }

  return {
    configured: true,
    async get(key) {
      try {
        return await readFile(await target(key));
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async put(key, value) {
      await writeFile(await target(key, true), value, { flag: 'wx', mode: 0o600 });
    },
    async delete(key) {
      try {
        await unlink(await target(key));
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      }
    },
  };
}
