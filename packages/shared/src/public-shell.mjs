// Progressive public HTML: the same discovery entry remains usable before JS,
// and React takes over #root normally. Never insert account or fixture data here.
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

export function publicShell(html, role, route, origin) {
  if (role !== 'tenant') return html;
  const owner = new URL('/auth/sign-up', origin);
  owner.hostname = 'owner.' + (owner.hostname === '127.0.0.1' ? 'localhost' : owner.hostname.replace(/^www\./, ''));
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
        .replace(/<script src="\/_expo\/static\/js\/web\/[^"]+\.js" defer><\/script>/g, '')
        .replace('<div id="root"></div>', () => '<div id="root">' + policy + '</div>');
    }
    const summary = `<div class="public-shell public-info"><main><a href="/">FindNearPG home</a>
      <h1>${page.title}</h1><p>${page.description}</p>${content}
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
  const content = `<div class="public-shell public-home">
    <header><a href="/" aria-label="FindNearPG home"><img src="/assets/findnearpg.png" width="32" height="32" alt=""><span>FindNear<span>PG</span></span></a>
      <nav aria-label="Main navigation"><a href="/" aria-current="page">Home</a><a href="/search">Search</a><a href="/saved">Saved</a><a href="/bookings">Bookings</a></nav>
      <a href="${owner}">List your PG</a><a href="/auth/sign-in">Sign in</a></header>
    <main><section class="public-hero" aria-labelledby="public-title">
      <div><h1 id="public-title">Find your PG in <span>Bengaluru</span></h1>
        <p>Compare rents, shortlist rooms and arrange a visit with the owner.</p></div>
      <img class="skyline" src="${source}" srcset="${srcset}" sizes="${sizes}" width="1320" height="411" alt="Bengaluru skyline" loading="eager" fetchpriority="high">
    </section>
    <form action="/search" method="get"><input type="hidden" name="city" value="Bengaluru">
      <label>Locality<input name="area" maxlength="80" placeholder="Search a Bengaluru locality"></label><button type="submit">Search PGs</button></form>
    <section class="public-benefits" aria-label="How FindNearPG works">
      <div><h2>Verified contact</h2><p>Owner numbers appear after verification.</p></div>
      <div><h2>Save your favourites</h2><p>Compare rent and meals from your shortlist.</p></div>
      <div><h2>Request a visit</h2><p>Choose a day and track the owner’s reply. No payment is taken.</p></div>
    </section>
    <p><a href="/search">Browse PGs</a> · <a href="/support">Help and support</a> · <a href="${owner}">Create an owner account</a></p>
    <section aria-label="Before you request a visit">${publicAnswers.map(({ question, answer }) => `<h2>${question}</h2><p>${answer}</p>`).join('')}</section>
    </main><footer><a href="/legal/privacy">Privacy policy</a> · <a href="/legal/terms">Terms of use</a></footer>
  </div>`;
  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript><p>Sign-in and visit requests need JavaScript. You can use the search and information links below.</p></noscript>')
    .replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>');
}
