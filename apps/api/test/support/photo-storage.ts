import { readFile } from 'node:fs/promises';
import { adminQuery } from '../../src/db.js';
import type { PhotoStorage } from '../../src/photo-services.js';

export class TestPhotoStorage implements PhotoStorage {
  readonly configured = true;
  private readonly files = new Map<string, Uint8Array>();

  async get(key: string): Promise<Uint8Array | null> {
    const value = this.files.get(key);
    return value ? new Uint8Array(value) : null;
  }

  async put(key: string, value: Uint8Array): Promise<void> {
    this.files.set(key, new Uint8Array(value));
  }

  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }
}

export async function createSeededPhotoStorage(): Promise<TestPhotoStorage> {
  const storage = new TestPhotoStorage();
  const [rows, sample] = await Promise.all([
    adminQuery<{ storage_path: string }>('select storage_path from property_photos'),
    readFile(new URL('../../db/seed-assets/single-room.jpg', import.meta.url)),
  ]);
  for (const row of rows) await storage.put(row.storage_path, sample);
  return storage;
}
