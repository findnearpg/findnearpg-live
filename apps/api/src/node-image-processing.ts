import sharp from 'sharp';
import {
  isPhotoRenditionFormat,
  isPhotoRenditionWidth,
  UnconfiguredPhotoStorage,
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

/** Image processing is provider independent; production storage is injected separately. */
export function createNodePhotoServices(photos: PhotoStorage = new UnconfiguredPhotoStorage()): ApiServices {
  return {
    photos,
    photoNormalizer: new SharpPhotoNormalizer(),
    photoRenditioner: new SharpPhotoRenditioner(),
  };
}
