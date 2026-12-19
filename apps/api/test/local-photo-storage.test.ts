import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { localPhotoStorage } from '../src/local-photo-storage.js';

const roots: string[] = [];
async function directory() {
  const dir = await mkdtemp(path.join(tmpdir(), 'fnpg-photos-'));
  roots.push(dir);
  return dir;
}

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

it('stores bytes across restarts, refuses overwrite and tolerates repeated cleanup', async () => {
  const root = await directory();
  const key = randomUUID() + '/' + randomUUID() + '.jpg';
  const bytes = new Uint8Array([1, 2, 3]);
  const original = await localPhotoStorage(root);
  expect(await original.get(key)).toBeNull();
  await original.put(key, bytes);
  await expect(original.put(key, bytes)).rejects.toMatchObject({ code: 'EEXIST' });
  const reopened = await localPhotoStorage(root);
  expect(await reopened.get(key)).toEqual(Buffer.from(bytes));
  await reopened.delete(key);
  await reopened.delete(key);
  expect(await original.get(key)).toBeNull();
});

it('rejects traversal and linked directories for every operation', async () => {
  const root = await directory();
  const photos = await localPhotoStorage(root);
  const id = randomUUID();
  await symlink(await directory(), path.join(root, id), 'junction');
  for (const key of ['../outside.jpg', id + '/' + randomUUID() + '.jpg']) {
    await expect(photos.get(key)).rejects.toThrow('Unsafe');
    await expect(photos.put(key, new Uint8Array([1]))).rejects.toThrow('Unsafe');
    await expect(photos.delete(key)).rejects.toThrow('Unsafe');
  }
});
