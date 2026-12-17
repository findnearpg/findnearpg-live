import { brotliCompressSync, constants } from 'node:zlib';
import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { portalHead } from './portal-pages.mjs';
import { validateStoreSettings } from './app-downloads.mjs';

const file = new URL('../apps/mobile/dist/index.html', import.meta.url);
const apps = JSON.parse(await readFile(new URL('../store-apps.json', file), 'utf8'));
validateStoreSettings(apps);
const html = await readFile(file, 'utf8');
await copyFile(new URL('../assets/icon.png', file), new URL('assets/findnearpg.png', file));
for (const size of [192, 512]) {
  await copyFile(new URL(`../assets/web-icon-${size}.png`, file), new URL(`assets/web-icon-${size}.png`, file));
}
// Each portal is hosted on its own origin, so installation stays within that role.
for (const role of ['tenant', 'owner', 'admin']) {
  const name = role === 'tenant' ? 'FindNearPG' : 'FindNearPG ' + (role === 'owner' ? 'Owner' : 'Admin');
  await writeFile(new URL(`assets/${role}.webmanifest`, file), JSON.stringify({
    id: '/', name, short_name: name, start_url: '/', scope: '/',
    display: 'fullscreen', background_color: '#FFF8EE', theme_color: '#FFF8EE',
    icons: [192, 512].map(size => ({ src: `/assets/web-icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  }));
}
const assetPath = 'assets/assets/';
// Web uses CSS font faces; copy the source subsets because Metro need not import them.
await mkdir(new URL(assetPath + 'fonts/', file), { recursive: true });
const fontFiles = (await readdir(new URL('../apps/mobile/assets/fonts/', import.meta.url)))
  .filter(name => /^Inter_\w+\.woff2$/.test(name));
for (const name of fontFiles) {
  await copyFile(new URL('../apps/mobile/assets/fonts/' + name, import.meta.url), new URL(assetPath + 'fonts/' + name, file));
}
const fonts = fontFiles.filter(name => /Inter_(400Regular|600SemiBold)\./.test(name))
  .map(name => `<link rel="preload" href="/${assetPath}fonts/${name}" as="font" type="font/woff2" crossorigin>`);
const fontStyles = fontFiles.map(name => `@font-face{font-family:"${name.split('.')[0]}";src:url("/${assetPath}fonts/${name}") format("woff2");font-display:swap}`).join('');
const skylineFiles = (await readdir(new URL(assetPath, file)))
  .filter(name => /^bengaluru-(640|960|1320)\./.test(name));
if (skylineFiles.length !== 3) throw new Error('Responsive skyline variants missing');
const skylineSet = skylineFiles.map(name => '/' + assetPath + name + ' ' + name.match(/-(\d+)\./)[1] + 'w').join(', ');
const skylineSizes = '(min-width: 1200px) 660px, (min-width: 880px) 57vw, (min-width: 560px) 520px, calc(100vw - 32px)';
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
    '<style>' + fontStyles + '</style>',
    role === 'tenant' ? `<link rel="preload" as="image" imagesrcset="${skylineSet}" imagesizes="${skylineSizes}" fetchpriority="high">` : '',
    role === 'tenant' ? '<style>.skyline{display:block;aspect-ratio:1320/411;object-fit:contain;width:100%;height:auto;max-width:520px;margin-top:14px;align-self:center}.skyline-wide{position:absolute;bottom:-1px;right:0;width:57%;max-width:none;margin-top:0;align-self:flex-end}</style>' : '',
    '<!--portal-meta-->' + portalHead(role, '/', null, false) + '<!--/portal-meta-->',
    `<meta name="findnearpg-portal" content="${role}">`,
    role === 'owner' ? '<style>' + ownerStyles.replace('BENGALURU_PHOTO', '/' + assetPath + skyline) + '</style>' : '',
    role === 'tenant' ? '<style data-app-only>' + renterStyles + '</style>' : '',
    role !== 'admin' ? '<style data-app-only>' + storeStyles + '</style>' : '',
    `<meta name="theme-color" content="${color}">`,
    `<link rel="manifest" href="/assets/${role}.webmanifest">`,
    '<link rel="apple-touch-icon" href="/assets/findnearpg.png">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    `<meta name="apple-mobile-web-app-title" content="FindNearPG${role === 'tenant' ? '' : role === 'owner' ? ' Owner' : ' Admin'}">`,
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    '<meta property="og:type" content="website">',
    '<style>body{margin:0}html,body,#root{min-height:100%;min-height:100dvh}@media(display-mode:fullscreen),(display-mode:standalone){body{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);box-sizing:border-box}}</style>',
    role === 'tenant' ? '<style>' + await readFile(new URL('../packages/shared/src/public-shell.css', import.meta.url), 'utf8') + '</style>' : '',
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
    brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: source.length > 100_000 ? 10 : 6 } }),
  );
}
