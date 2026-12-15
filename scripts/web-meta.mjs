import { validateStoreSettings } from './app-downloads.mjs';
import { brotliCompressSync, constants } from 'node:zlib';
import { readFile, writeFile, readdir } from 'node:fs/promises';

const file = new URL('../apps/mobile/dist/index.html', import.meta.url);
const apps = JSON.parse(await readFile(new URL('../store-apps.json', file), 'utf8'));
validateStoreSettings(apps);
const palette = JSON.parse(await readFile(new URL('../apps/mobile/src/brand.json', import.meta.url), 'utf8'));
const variables = Object.entries(palette).map(([key, color]) => '--' + key + ':' + color).join(';');
const storeStyles = '.mobile-apps,.portal-apps{' + variables + '}\n' +
  await readFile(new URL('../apps/mobile/src/store-links.css', import.meta.url), 'utf8');
const html = await readFile(file, 'utf8');
const metadata = [
  '<style>' + storeStyles + '</style>',
  '<title>FindNearPG | Paying guest rooms in Bengaluru</title>',
  '<meta name="description" content="Find PG rooms in Bengaluru by locality, monthly rent and sharing option. Compare amenities, save rooms and request a visit.">',
  '<meta name="theme-color" content="#FFF6EB">',
  '<meta property="og:title" content="FindNearPG | Paying guest rooms in Bengaluru">',
  '<meta property="og:type" content="website">',
  '<style>:focus-visible{outline:2px solid #BC4321;outline-offset:2px}input,textarea{min-width:0} [role="button"]:hover,[role="link"]:hover{filter:brightness(.96)} @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}</style>',
];
if (!html.includes('<title>FindNearPG</title>')) throw new Error('Check Expo HTML metadata');
await writeFile(file, html.replace('<title>FindNearPG</title>', metadata.join('\n    ')));

// Keep the original JS for clients without Brotli and static hosts without negotiation.
const bundles = new URL('./_expo/static/js/web/', file);
for (const name of await readdir(bundles)) {
  if (!name.endsWith('.js')) continue;
  const source = await readFile(new URL(name, bundles));
  await writeFile(
    new URL(name + '.br', bundles),
    brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
  );
}
