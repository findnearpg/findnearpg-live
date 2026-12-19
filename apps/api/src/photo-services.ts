import { ApiError } from './errors.js';

export interface PhotoStorage {
  /** False until a separate image-storage provider has been configured. */
  readonly configured: boolean;
  get(key: string): Promise<Uint8Array | null>;
  put(key: string, value: Uint8Array): Promise<void>;
  delete(key: string): Promise<void>;
}

export class UnconfiguredPhotoStorage implements PhotoStorage {
  readonly configured = false;

  private unavailable(): never {
    throw new ApiError(503, 'Image storage is not configured yet.', 'service_unavailable');
  }

  async get(_key: string): Promise<Uint8Array | null> { return this.unavailable(); }
  async put(_key: string, _value: Uint8Array): Promise<void> { return this.unavailable(); }
  async delete(_key: string): Promise<void> { return this.unavailable(); }
}

export interface PhotoNormalizer {
  normalize(value: Uint8Array, contentType: string): Promise<Uint8Array>;
}

export const PHOTO_RENDITION_WIDTHS = [160, 320, 640, 960, 1280] as const;
export type PhotoRenditionWidth = (typeof PHOTO_RENDITION_WIDTHS)[number];
export type PhotoRenditionFormat = 'webp' | 'jpeg';
export type PhotoCachePolicy = 'private, no-store' | 'public, max-age=300, must-revalidate';

export interface PhotoRenditioner {
  render(
    value: Uint8Array,
    width: PhotoRenditionWidth,
    format: PhotoRenditionFormat,
    cacheControl: PhotoCachePolicy,
  ): Promise<Uint8Array>;
}

export interface ApiServices {
  photos: PhotoStorage;
  photoNormalizer: PhotoNormalizer;
  photoRenditioner: PhotoRenditioner;
}

export function isPhotoRenditionWidth(value: unknown): value is PhotoRenditionWidth {
  return PHOTO_RENDITION_WIDTHS.some((width) => width === value);
}

export function isPhotoRenditionFormat(value: unknown): value is PhotoRenditionFormat {
  return value === 'webp' || value === 'jpeg';
}

export function assertSafePhotoKey(key: string): void {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|jpeg|png|webp)$/i.test(key)) {
    throw new Error('Unsafe photo storage key');
  }
}
