// Public HTML contains anonymous information only. The interactive app owns
// account state, consent, geolocation, advanced filters and all mutations.
import { publicAnswers } from './public-answers.mjs';
import { publicPages } from './web-portals.mjs';
import { privacy, terms } from './policies.mjs';

const escapePolicy = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const policyHtml = policy => '<p>' + escapePolicy(policy.updated) + '</p>' + policy.sections
  .map(({ title, body }) => '<section><h2>' + escapePolicy(title) + '</h2><p>' + escapePolicy(body) + '</p></section>')
  .join('');
const information = new Map([
  ['/legal/privacy', policyHtml(privacy) + '<a href="/account-deletion">How to delete your account</a>'],
  ['/legal/terms', policyHtml(terms)],
  ['/account-deletion', '<p>You can request deletion here on the web or in the FindNearPG app under Account. We verify your password, revoke active sessions, remove profile and verification files, cancel active visit requests, and anonymize retained visit receipts. Historical receipts remain only so the other participant can keep their booking history.</p><a href="/legal/privacy">Read the privacy policy</a>'],
  ['/support', publicAnswers.map(({ question, answer }) => `<h2>${question}</h2><p>${answer}</p>`).join('')],
]);

const escapeAttribute = value => escapePolicy(value).replaceAll('"', '&quot;');
export function searchForm(filters) {
  const field = name => escapeAttribute(filters.get(name) ?? '');
  const options = (name, choices) => choices.map(([key, label]) =>
    `<option value="${key}"${filters.get(name) === key ? ' selected' : ''}>${label}</option>`).join('');
  const rent = filters.get('maxRent');
  const budgets = ['5000', '10000', '15000', '20000'];
  if (rent && /^\d{4,6}$/.test(rent) && !budgets.includes(rent)) budgets.push(rent);
  return `<form action="/search" method="get" class="pg-search" role="search">
    <label>City<input name="city" value="${field('city')}" maxlength="60" placeholder="All cities"></label>
    <label>Locality<input name="area" value="${field('area')}" maxlength="80" placeholder="All localities"></label>
    <label>Monthly rent<select name="maxRent"><option value="">Any budget</option>${options('maxRent',
      budgets.map(amount => [amount, 'Up to ₹' + Number(amount).toLocaleString('en-IN')]))}</select></label>
    <label>PG type<select name="gender"><option value="">Everyone</option>${options('gender',
      [['boys','Boys'], ['girls','Girls'], ['coed','Co-ed']])}</select></label>
    ${['sharing','food','amenities','available','sort'].filter(key => filters.has(key)).map(key =>
      `<input type="hidden" name="${key}" value="${field(key)}">`).join('')}
    <button type="submit">Search PGs</button>
    <div class="pg-tools"><button name="interactive" value="location">Choose location</button>
      <button name="interactive" value="filters">More filters</button>
      <button name="interactive" value="nearby">Nearby search</button></div>
  </form>`;
}

const appScripts = /<script src="\/_expo\/static\/js\/web\/[^"]+\.js" defer><\/script>/g;

function discoveryStyles(html, includeBold) {
  // Swap to the same subset on both slow and fast connections. With optional
  // loading, the browser can retain a different face for an entire visit.
  const weights = includeBold ? ['400Regular', '600SemiBold', '700Bold'] : ['400Regular', '600SemiBold'];
  const subset = weight => '/assets/discovery/Inter_' + weight + '.woff2';
  const faces = weights.map(weight =>
    `@font-face{font-family:"Inter_${weight}";src:url("${subset(weight)}") format("woff2");font-display:swap;unicode-range:U+0020-00FF,U+2000-206F,U+20B9,U+2190-2193}`).join('');
  const preloads = weights.map(weight =>
    `<link rel="preload" href="${subset(weight)}" as="font" type="font/woff2" crossorigin>`).join('');
  // The closed native select can retain fallback metrics after a font swap.
  // Use the platform face for both its displayed value and options.
  const controls = '.pg-search select{font-family:system-ui,sans-serif}';
  return html.replace(/<style data-app-only>[\s\S]*?<\/style>/g, '')
    .replace(/<link rel="preload" href="\/assets\/assets\/fonts\/[^"]+" as="font"[^>]*>/g, '')
    .replace('</head>', preloads + '<style>' + faces + controls + '</style></head>');
}

export function publicShell(html, role, route, origin, guest = false) {
  if (role !== 'tenant') return html;
  const owner = new URL('/auth/sign-up', origin);
  owner.hostname = 'owner.' + (owner.hostname === '127.0.0.1' ? 'localhost' : owner.hostname.replace(/^www\./, ''));
  if (guest && (route !== '/' || html.includes('imagesrcset='))) {
    html = html.replace(appScripts, '');
    if (route === '/' || route === '/search' || route === '/support') {
      html = discoveryStyles(html, route !== '/search');
    }
    if (route === '/' || route.startsWith('/listing/')) {
      html = html.replace('</head>', '<script src="/assets/discovery.js" defer></script></head>');
    }
  }
  if (route !== '/') {
    const document = html.replace(/<link rel="preload" as="image"[^>]+>/, '');
    const page = publicPages.get(route);
    const content = information.get(route);
    if (!page || !content) return document;
    // Direct visits to read-only policies need no Expo runtime. In-app navigation
    // and native screens still use the same policy sections via the Expo routes.
    if (route === '/legal/terms' || route === '/legal/privacy') {
      const policy = `<div class="public-shell public-info policy">
        <header><a href="/"><img src="/assets/findnearpg.png" width="32" height="32" alt="">FindNearPG</a>
          <a href="/account">My account</a></header>
        <main><nav aria-label="Main navigation"><a href="/search">Search PGs</a><a href="/saved">Saved rooms</a>
          <a href="/bookings">Visit requests</a><a href="/notifications">Notifications</a></nav>
          <h1>${page.title}</h1><p>${page.description}</p>${content}</main>
        <footer class="renter-footer"><nav aria-label="More information">
          <a href="/search">Browse PGs</a><a href="/support">Help and support</a>
          <a href="/legal/privacy">Privacy policy</a><a href="/legal/terms">Terms of use</a>
          <a href="/account-deletion">Account deletion</a><a href="${owner.origin}/">Open owner portal</a>
        </nav></footer></div>`;
      return document.replace(/<noscript>[\s\S]*?<\/noscript>/, '')
        .replace(appScripts, '')
        .replace('<div id="root"></div>', () => '<div id="root">' + policy + '</div>');
    }
    const summary = `<div class="public-shell public-info"><main><a href="/">FindNearPG home</a>
      <h1>${page.title}</h1><p>${page.description}</p>
      ${guest && route === '/support' ? '<a class="pg-primary" href="/support?interactive=contact">Contact support</a>' : ''}
      ${content}
      ${guest && route === '/account-deletion' ? '<a class="pg-primary" href="/auth/sign-in?next=%2Faccount-deletion">Sign in to delete account</a>' : ''}
      <noscript><p>Enable JavaScript to use forms and account actions.</p></noscript>
      <nav aria-label="More information"><a href="/search">Search PGs</a>
      ${route === '/support' ? '<a href="/legal/terms">Terms of use</a>' : '<a href="/support">Help and support</a>'}</nav>
      </main></div>`;
    return document.replace(/<noscript>[\s\S]*?<\/noscript>/, '')
      .replace('<div id="root"></div>', () => '<div id="root">' + summary + '</div>');
  }
  const srcset = html.match(/imagesrcset="([^"]+)"/)?.[1];
  const sizes = html.match(/imagesizes="([^"]+)"/)?.[1];
  const source = srcset?.split(', ').find(item => item.endsWith(' 1320w'))?.split(' ')[0];
  if (!source || !sizes) return html;
  const compact = guest && srcset.split(', ').find(item => item.endsWith(' 640w'))?.split(' ')[0];
  const phoneImage = '/assets/discovery/bengaluru-640.avif';
  if (compact) {
    html = html.replace(/<link rel="preload" as="image"[^>]+>/, tag =>
      `<link rel="preload" as="image" media="(max-width: 480px)" type="image/avif" href="${phoneImage}" fetchpriority="high">` +
      tag.replace('as="image"', 'as="image" media="(width > 480px)"'));
  }
  const content = `<div class="public-shell public-home">
    <header><a href="/" aria-label="FindNearPG home"><img src="/assets/web-icon-192.png" width="32" height="32" alt=""><span>FindNear<span>PG</span></span></a>
      <nav aria-label="Main navigation"><a href="/" aria-current="page">Home</a><a href="/search">Search</a><a href="/saved">Saved</a><a href="/bookings">Bookings</a></nav>
      <a href="${owner}">List your PG</a><a href="/auth/sign-in">Sign in</a></header>
    <main><section class="public-hero" aria-labelledby="public-title">
      <div><h1 id="public-title">Find your PG in <span>Bengaluru</span></h1>
        <p>Compare rents, shortlist rooms and arrange a visit with the owner.</p></div>
      ${compact ? `<picture style="display:contents"><source media="(max-width: 480px)" type="image/avif" srcset="${phoneImage}">
      <source media="(max-width: 480px)" srcset="${compact}">` : ''}
      <img class="skyline" src="${source}" srcset="${srcset}" sizes="${sizes}" width="1320" height="411" alt="Bengaluru skyline" loading="eager" fetchpriority="high">
      ${compact ? '</picture>' : ''}
    </section>
    ${searchForm(new URLSearchParams({ city: 'Bengaluru' }))}
    ${guest ? `<nav class="pg-links" aria-label="Quick searches"><a href="/search?sharing=1">Single room</a>
      <a href="/search?sharing=2">2-sharing</a><a href="/search?available=1">Open beds</a><a href="/search?sort=rating">Top rated</a></nav>
      <a href="/?interactive=library">Saved searches and app downloads</a>
      <section class="catalogue featured" aria-label="Featured PGs"><div class="pg-links"><h2>Featured PGs</h2>
      <a href="/search">View all</a></div><div id="featured" aria-live="polite"><a href="/search">Browse available PGs</a></div></section>
      <div id="recent"></div>` : ''}
    <section class="public-benefits" aria-label="How FindNearPG works">
      <div><h2>Verified contact</h2><p>Owner numbers appear after verification.</p></div>
      <div><h2>Save your favourites</h2><p>Compare rent and meals from your shortlist.</p></div>
      <div><h2>Request a visit</h2><p>Choose a day and track the owner’s reply. No payment is taken.</p></div>
    </section>
    <p><a href="/search">Browse PGs</a> · <a href="/support">Help and support</a> · <a href="${owner}">Create an owner account</a></p>
    <section aria-label="Before you request a visit">${publicAnswers.map(({ question, answer }) => `<h2>${question}</h2><p>${answer}</p>`).join('')}</section>
    </main><footer><a href="/legal/privacy">Privacy policy</a><a href="/legal/terms">Terms of use</a>
      <a href="/account-deletion">Account deletion</a><a href="/account">My account</a></footer>
  </div>`;
  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript><p>Sign-in and visit requests need JavaScript. You can use the search and information links below.</p></noscript>')
    .replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>');
}
