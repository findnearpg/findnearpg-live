import {
  assertSafePhotoKey,
  isPhotoRenditionFormat,
  isPhotoRenditionWidth,
  type ApiServices,
  type PhotoCachePolicy,
  type PhotoNormalizer,
  type PhotoRenditionFormat,
  type PhotoRenditioner,
  type PhotoRenditionWidth,
  type PhotoStorage,
} from './photo-services.js';

export interface R2PhotoBucket {
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(
    key: string,
    value: Uint8Array,
    options: { httpMetadata: { contentType: string } },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}

interface ImagesOutput {
  response(options?: { headers?: Record<string, string> }): Response;
}

interface ImagesTransformer {
  transform(options: { width: number; height: number; fit: 'scale-down' }): ImagesTransformer;
  output(options: { format: 'image/jpeg' | 'image/webp'; quality: number; anim: false }): Promise<ImagesOutput>;
}

export interface ImagesBinding {
  info(stream: ReadableStream<Uint8Array>): Promise<{
    format: string;
    width?: number;
    height?: number;
  }>;
  input(stream: ReadableStream<Uint8Array>): ImagesTransformer;
}

class R2PhotoStorage implements PhotoStorage {
  constructor(private readonly bucket: R2PhotoBucket) {}

  async get(key: string): Promise<Uint8Array | null> {
    assertSafePhotoKey(key);
    const object = await this.bucket.get(key);
    return object ? new Uint8Array(await object.arrayBuffer()) : null;
  }

  async put(key: string, value: Uint8Array): Promise<void> {
    assertSafePhotoKey(key);
    await this.bucket.put(key, value, { httpMetadata: { contentType: 'image/jpeg' } });
  }

  async delete(key: string): Promise<void> {
    assertSafePhotoKey(key);
    await this.bucket.delete(key);
  }
}

function withoutJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Image service returned an invalid JPEG');
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  let scanStart: number | undefined;
  let foundEnd = false;

  while (offset < bytes.length) {
    if (scanStart !== undefined) {
      while (offset < bytes.length && bytes[offset] !== 0xff) offset++;
      if (offset >= bytes.length) break;
      const markerStart = offset;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      const marker = bytes[offset];
      if (marker === undefined) break;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset++;
        continue;
      }
      // Keep the entire entropy-coded scan, including escaped bytes and restart
      // markers. Progressive JPEGs can have several scans between metadata blocks.
      parts.push(bytes.subarray(scanStart, markerStart));
      offset = markerStart;
      scanStart = undefined;
    }

    const markerStart = offset;
    if (bytes[offset] !== 0xff) throw new Error('Image service returned a malformed JPEG');
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined) throw new Error('Image service returned a truncated JPEG');

    if (marker === 0xd9) {
      parts.push(bytes.subarray(markerStart, offset));
      foundEnd = true;
      break;
    }
    if (marker === 0xd8 || marker === 0x00) {
      throw new Error('Image service returned an invalid JPEG marker');
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(markerStart, offset));
      continue;
    }
    if (offset + 2 > bytes.length) throw new Error('Image service returned a truncated JPEG');

    const segmentLength = (bytes[offset]! << 8) | bytes[offset + 1]!;
    const segmentEnd = offset + segmentLength;
    if (segmentLength < 2 || segmentEnd > bytes.length) {
      throw new Error('Image service returned a malformed JPEG segment');
    }

    const metadata = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!metadata) parts.push(bytes.subarray(markerStart, segmentEnd));
    offset = segmentEnd;
    if (marker === 0xda) scanStart = offset;
  }

  if (!foundEnd) throw new Error('Image service returned a JPEG without an end marker');
  const length = parts.reduce((total, part) => total + part.length, 0);
  const clean = new Uint8Array(length);
  let cursor = 0;
  for (const part of parts) {
    clean.set(part, cursor);
    cursor += part.length;
  }
  return clean;
}

class CloudflarePhotoNormalizer implements PhotoNormalizer {
  constructor(private readonly images: ImagesBinding) {}

  async normalize(value: Uint8Array, contentType: string): Promise<Uint8Array> {
    const input = () => new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(value);
        controller.close();
      },
    });
    const info = await this.images.info(input());
    const formats: Record<string, string[]> = {
      'image/jpeg': ['image/jpeg', 'jpeg'],
      'image/png': ['image/png', 'png'],
      'image/webp': ['image/webp', 'webp'],
    };
    if (!formats[contentType]?.includes(info.format) || !info.width || !info.height ||
        info.width * info.height > 25_000_000) {
      throw new Error('Unsupported, mismatched or oversized image');
    }
    const output = await this.images
      .input(input())
      .transform({ width: 1600, height: 1600, fit: 'scale-down' })
      .output({ format: 'image/jpeg', quality: 84, anim: false });
    const response = output.response();
    if (!response.ok) throw new Error('Image optimization failed');
    return withoutJpegMetadata(new Uint8Array(await response.arrayBuffer()));
  }
}

class CloudflarePhotoRenditioner implements PhotoRenditioner {
  constructor(private readonly images: ImagesBinding) {}

  async render(
    value: Uint8Array,
    width: PhotoRenditionWidth,
    format: PhotoRenditionFormat,
    cacheControl: PhotoCachePolicy,
  ): Promise<Uint8Array> {
    if (!isPhotoRenditionWidth(width) || !isPhotoRenditionFormat(format) ||
        value.byteLength === 0 || value.byteLength > 20 * 1024 * 1024) {
      throw new Error('Unsupported photo rendition request');
    }
    const input = () => new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(value);
        controller.close();
      },
    });
    const imageFormat = format === 'webp' ? 'image/webp' : 'image/jpeg';
    const output = await this.images
      .input(input())
      .transform({ width, height: width, fit: 'scale-down' })
      .output({ format: imageFormat, quality: format === 'webp' ? 78 : 80, anim: false });
    const response = output.response({ headers: { 'Cache-Control': cacheControl } });
    if (!response.ok || response.headers.get('content-type')?.split(';', 1)[0] !== imageFormat) {
      throw new Error('Image service returned an invalid rendition');
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0) throw new Error('Image service returned an empty rendition');
    return bytes;
  }
}

export function createCloudflarePhotoServices(bucket: R2PhotoBucket, images: ImagesBinding): ApiServices {
  return {
    photos: new R2PhotoStorage(bucket),
    photoNormalizer: new CloudflarePhotoNormalizer(images),
    photoRenditioner: new CloudflarePhotoRenditioner(images),
  };
}
