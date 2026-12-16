import { lstat, mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  assertSafePhotoKey,
  isPhotoRenditionFormat,
  isPhotoRenditionWidth,
  type ApiServices,
  type PhotoNormalizer,
  type PhotoRenditionFormat,
  type PhotoRenditioner,
  type PhotoRenditionWidth,
  type PhotoStorage,
} from './photo-services.js';

const MAX_INPUT_PIXELS = 25_000_000;
const INPUT_FORMATS: Record<string, string> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
}

class LocalPhotoStorage implements PhotoStorage {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private pathFor(key: string): string {
    assertSafePhotoKey(key);
    const target = path.resolve(this.root, key);
    if (!isWithin(this.root, target)) throw new Error('Photo storage path escaped its root');
    return target;
  }

  private async verifyDirectory(directory: string): Promise<void> {
    const realRoot = await realpath(this.root);
    const realDirectory = await realpath(directory);
    if (realDirectory !== realRoot && !isWithin(realRoot, realDirectory)) {
      throw new Error('Photo storage directory escaped its root');
    }
  }

  async get(key: string): Promise<Uint8Array | null> {
    const target = this.pathFor(key);
    try {
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('Unexpected photo storage entry');
      const actual = await realpath(target);
      const realRoot = await realpath(this.root);
      if (!isWithin(realRoot, actual)) throw new Error('Photo storage path escaped its root');
      return await readFile(actual);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async put(key: string, value: Uint8Array): Promise<void> {
    const target = this.pathFor(key);
    const directory = path.dirname(target);
    await mkdir(directory, { recursive: true });
    await this.verifyDirectory(directory);
    await writeFile(target, value, { flag: 'wx', mode: 0o600 });
  }

  async delete(key: string): Promise<void> {
    const target = this.pathFor(key);
    try {
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('Unexpected photo storage entry');
      const actual = await realpath(target);
      const realRoot = await realpath(this.root);
      if (!isWithin(realRoot, actual)) throw new Error('Photo storage path escaped its root');
      await unlink(actual);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

class SharpPhotoNormalizer implements PhotoNormalizer {
  async normalize(value: Uint8Array, contentType: string): Promise<Uint8Array> {
    const expectedFormat = INPUT_FORMATS[contentType];
    if (!expectedFormat) throw new Error('Unsupported image type');
    const photo = sharp(Buffer.from(value), { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'warning' });
    const info = await photo.metadata();
    if (info.format !== expectedFormat || (info.pages ?? 1) > 1) {
      throw new Error('Image format mismatch or animation');
    }
    return photo
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
  }
}

class SharpPhotoRenditioner implements PhotoRenditioner {
  async render(value: Uint8Array, width: PhotoRenditionWidth, format: PhotoRenditionFormat): Promise<Uint8Array> {
    if (!isPhotoRenditionWidth(width) || !isPhotoRenditionFormat(format) ||
        value.byteLength === 0 || value.byteLength > 20 * 1024 * 1024) {
      throw new Error('Unsupported photo rendition request');
    }
    const image = sharp(Buffer.from(value), { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'warning' })
      .rotate()
      .resize(width, width, { fit: 'inside', withoutEnlargement: true, fastShrinkOnLoad: true });
    const result = format === 'webp'
      ? await image.webp({ quality: 78, effort: 4 }).toBuffer()
      : await image.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    if (result.byteLength === 0) throw new Error('Photo rendition was empty');
    return result;
  }
}

export function createNodePhotoServices(uploadDir: string): ApiServices {
  return {
    photos: new LocalPhotoStorage(uploadDir),
    photoNormalizer: new SharpPhotoNormalizer(),
    photoRenditioner: new SharpPhotoRenditioner(),
  };
}
