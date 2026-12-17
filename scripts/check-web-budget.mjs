// Run against a fresh production export. Check the bytes the browser actually
// downloads at startup, including the integrity of precompressed JS assets.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { brotliDecompressSync } from 'node:zlib';

const root = new URL('../apps/mobile/dist/', import.meta.url);
const read = src => readFile(new URL('.' + src, root));
const html = (await read('/index.html')).toString();
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
assert.ok(tags.length, 'Missing initial scripts');
let scripts = 0;
for (const [tag, src] of tags) {
  assert.match(src, /^\/_expo\/static\/js\/web\/[\w-]+\.js$/);
  assert.match(tag, /\bdefer\b/, 'Initial scripts must be deferred');
  const compressed = await read(src + '.br');
  assert.ok(brotliDecompressSync(compressed).equals(await read(src)), 'Stale compressed asset');
  scripts += compressed.length;
}
assert.ok(scripts <= 400 * 1024, 'Initial Brotli JS exceeds 400 KiB');
const fonts = [...html.matchAll(/<link rel="preload" href="(\/assets\/[\w/.-]+\.woff2)" as="font"/g)];
assert.equal(fonts.length, 2, 'Expected regular and semibold preloads');
let fontBytes = 0;
for (const [, src] of fonts) fontBytes += (await read(src)).length;
assert.ok(fontBytes <= 90 * 1024, 'Preloaded fonts exceed 90 KiB');
const images = {};
for (const [width, kib] of [[640, 55], [960, 110], [1320, 210]]) {
  const src = html.match(new RegExp('(/assets/assets/bengaluru-' + width + '[.][a-f0-9]+[.]webp) ' + width + 'w'))?.[1];
  assert.ok(src, 'Missing responsive skyline at ' + width);
  images[width] = (await read(src)).length;
  assert.ok(images[width] <= kib * 1024, 'Oversize skyline at ' + width);
}
const phone = await read('/assets/discovery/bengaluru-640.avif');
assert.equal(phone.toString('ascii', 4, 12), 'ftypavif');
assert.ok(phone.length < 32 * 1024, 'Oversize phone skyline');
console.log(JSON.stringify({ brotliJavaScriptBytes: scripts, preloadedFontBytes: fontBytes, webpBytes: images, avifBytes: phone.length }));
