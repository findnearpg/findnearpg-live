import { expect, it } from 'vitest';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { createCloudflarePhotoServices, type ImagesBinding, type R2PhotoBucket } from '../src/cloudflare-photo-services.js';

it.each([true, false])('retains decoded pixels when stripping JPEG metadata (progressive=%s)', async progressive => {
  const source = await readFile(new URL('../db/seed-assets/single-room.jpg', import.meta.url));
  const jpeg = await sharp(source).resize(320).withExif({ IFD0: { Artist: 'QA fixture' } })
    .jpeg({ progressive }).toBuffer();
  const services = createCloudflarePhotoServices({
    get: async () => null, put: async () => undefined, delete: async () => undefined,
  }, {
    info: async () => ({ format: 'jpeg', width: 320, height: 240 }),
    input: () => ({
      transform() { return this; },
      output: async () => ({ response: () => new Response(new Uint8Array(jpeg)) }),
    }),
  });
  const cleaned = await services.photoNormalizer.normalize(jpeg, 'image/jpeg');
  expect((await sharp(jpeg).metadata()).exif).toBeDefined();
  expect((await sharp(cleaned).metadata()).exif).toBeUndefined();
  expect((await sharp(cleaned).raw().toBuffer()).equals(await sharp(jpeg).raw().toBuffer())).toBe(true);
});

it('passes bounded dimensions, output format, and cache policy to Cloudflare Images', async () => {
  const observedTransforms: { width: number; height: number; fit: 'scale-down' }[] = [];
  const observedOutputs: { format: 'image/jpeg' | 'image/webp'; quality: number; anim: false }[] = [];
  const observedCachePolicies: string[] = [];
  const images: ImagesBinding = {
    info: async () => ({ format: 'jpeg', width: 1200, height: 800 }),
    input: () => ({
      transform(options) {
        observedTransforms.push(options);
        return this;
      },
      output: async (options) => {
        observedOutputs.push(options);
        return {
          response: (responseOptions) => {
            const cacheControl = new Headers(responseOptions?.headers).get('cache-control');
            if (cacheControl) observedCachePolicies.push(cacheControl);
            return new Response(Uint8Array.of(1, 2, 3), {
              headers: { 'content-type': options.format },
            });
          },
        };
      },
    }),
  };
  const bucket: R2PhotoBucket = {
    get: async () => null,
    put: async () => undefined,
    delete: async () => undefined,
  };
  const services = createCloudflarePhotoServices(bucket, images);

  const publicBytes = await services.photoRenditioner.render(
    Uint8Array.of(9, 8, 7), 320, 'webp', 'public, max-age=300, must-revalidate',
  );
  const privateBytes = await services.photoRenditioner.render(
    Uint8Array.of(6, 5, 4), 960, 'jpeg', 'private, no-store',
  );

  expect([...publicBytes]).toEqual([1, 2, 3]);
  expect([...privateBytes]).toEqual([1, 2, 3]);
  expect(observedTransforms).toEqual([
    { width: 320, height: 320, fit: 'scale-down' },
    { width: 960, height: 960, fit: 'scale-down' },
  ]);
  expect(observedOutputs.map(({ format, quality, anim }) => ({ format, quality, anim }))).toEqual([
    { format: 'image/webp', quality: 78, anim: false },
    { format: 'image/jpeg', quality: 80, anim: false },
  ]);
  expect(observedCachePolicies).toEqual([
    'public, max-age=300, must-revalidate',
    'private, no-store',
  ]);
});
