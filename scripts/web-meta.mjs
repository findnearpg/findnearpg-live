import { brotliCompressSync, constants } from 'node:zlib';
import { copyFile, readFile, writeFile, readdir } from 'node:fs/promises';
import { portalHead } from './portal-pages.mjs';
import { validateStoreSettings } from './app-downloads.mjs';

const file = new URL('../apps/mobile/dist/index.html', import.meta.url);
const apps = JSON.parse(await readFile(new URL('../store-apps.json', file), 'utf8'));
validateStoreSettings(apps);
const html = await readFile(file, 'utf8');
await copyFile(new URL('../assets/icon.png', file), new URL('assets/findnearpg.png', file));
const assetPath = 'assets/assets/';
// The root layout waits for these local fonts before showing any screen.
const fonts = (await readdir(new URL(assetPath + 'fonts/', file)))
  .filter(name => /^Inter_\w+\.[a-f0-9]{32}\.woff2$/.test(name))
  .map(name => `<link rel="preload" href="/${assetPath}fonts/${name}" as="font" type="font/woff2" crossorigin>`);
const skyline = (await readdir(new URL(assetPath, file))).find(name => /^bengaluru\..*webp$/.test(name));
if (!skyline) throw new Error('Owner sign-in image missing from the Expo web export');
const palette = JSON.parse(await readFile(new URL('../apps/mobile/src/brand.json', import.meta.url), 'utf8'));
const variables = Object.entries(palette).map(([key, color]) => '--' + key + ':' + color).join(';');
const ownerStyles = '.op{' + variables + '}\n' + await readFile(new URL('../apps/mobile/src/owner/owner.css', import.meta.url), 'utf8');
const renterStyles = '.renter-footer,.renter-header{' + variables + '}\n' +
  await readFile(new URL('../apps/mobile/src/renter/footer.css', import.meta.url), 'utf8') +
  await readFile(new URL('../apps/mobile/src/renter/navigation.css', import.meta.url), 'utf8');
const storeStyles = '.mobile-apps,.portal-apps{' + variables + '}\n' +
  await readFile(new URL('../apps/mobile/src/store-links.css', import.meta.url), 'utf8');
if (!html.includes('<title>FindNearPG</title>')) throw new Error('Check Expo HTML metadata');
for (const [role, color] of [
  ['tenant', palette.sand],
  ['owner', palette.sand],
  ['admin', '#182944'],
]) {
  const metadata = [
    ...fonts,
    '<!--portal-meta-->' + portalHead(role, '/', null, false) + '<!--/portal-meta-->',
    `<meta name="findnearpg-portal" content="${role}">`,
    role === 'owner' ? '<style>' + ownerStyles.replace('BENGALURU_PHOTO', '/' + assetPath + skyline) + '</style>' : '',
    role === 'tenant' ? '<style>' + renterStyles + '</style>' : '',
    role !== 'admin' ? '<style>' + storeStyles + '</style>' : '',
    `<meta name="theme-color" content="${color}">`,
    '<meta property="og:type" content="website">',
    '<style>body{margin:0}</style>',
    `<style>[role="button"]:not(:focus-visible){outline:none!important}:focus-visible{outline:2px solid ${palette.accent};outline-offset:2px}input,textarea{min-width:0} [role="button"]:hover,[role="link"]:hover{filter:brightness(.96)} @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}</style>`,
  ];
  await writeFile(role === 'tenant' ? file : new URL(role + '.html', file),
    html.replace('<title>FindNearPG</title>', metadata.join('\n    ')));
}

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
