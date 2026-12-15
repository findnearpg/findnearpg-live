export interface PhotoStorage {
  get(key: string): Promise<Uint8Array | null>;
  put(key: string, value: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface PhotoNormalizer {
  normalize(value: Uint8Array, contentType: string): Promise<Uint8Array>;
}

export interface ApiServices {
  photos: PhotoStorage;
  photoNormalizer: PhotoNormalizer;
}

export function assertSafePhotoKey(key: string): void {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i.test(key)) {
    throw new Error('Unsafe photo storage key');
  }
}
