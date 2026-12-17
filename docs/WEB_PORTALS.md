# FindNearPG web portals

The three websites share the Fastify service, PostgreSQL database, uploaded photos and design components. Each browser origin has its own navigation, login and session. The domain names below are configuration examples. No DNS records, certificates or hosted services are created by the build.

| Website | Local entry | Example HTTPS host | Signed-in destination |
| --- | --- | --- | --- |
| Renters | [Renter home](http://localhost:3000/) | `findnearpg.com` | Search and account |
| Owners | [Owner sign in](http://owner.localhost:3000/) | `owner.findnearpg.com` | Owner overview |
| Administrators | [Admin sign in](http://admin.localhost:3000/) | `admin.findnearpg.com` | Moderation overview |

## Renter website

The city control on Home and the location control on Search open the same picker. Selecting a city or locality updates the featured listings, search controls and room shortcuts. Recent choices last for the current in-memory session. The footer links to browsing, visits, support, account controls, the owner portal and legal pages. The owner and administrator workspaces retain their own navigation.

**Use current location** is optional and needs a secure browser context (HTTPS or localhost). The browser stops location updates after a fix, cancellation or timeout. It compares coordinates locally against a same-origin index downloaded on demand. Only text queries go to the listing API. When a listed city is within 25 km of its reference point, the picker suggests the city. For Bengaluru, a sufficiently accurate fix can also suggest a nearby locality within 1.5 km when it matches a returned locality. These are approximate place names. Properties are filtered by name and are not ranked by distance. Manual search is available for all listed locations even when detection is unavailable.

### Place index

The file `apps/mobile/public/assets/india-places-v1.json` is a filtered, rounded extract of [GeoNames India](https://download.geonames.org/export/dump/IN.zip) from 15 December 2026, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit goes to [GeoNames](https://www.geonames.org/). The extract includes Indian cities with at least 15,000 residents and selected administrative centres, plus populated places around Bengaluru. Run `node scripts/build-place-index.mjs` with the extracted UTF-8 IN.txt file on standard input to refresh it. Rebuild the site and verify that the index and `/api/locations` both return JSON. No external geocoder or new browser network permission is needed.

## Owner website

Open [the owner overview](http://owner.localhost:3000/owner) to see pending visits, verification status and any listings that need changes. The counts open the relevant filtered lists. At smaller widths, use the menu in the top left to move between sections.

- **My listings** supports search by PG name, city or locality. Each listing has separate controls for rooms, photos and property details. Save each room separately. Preview opens the saved version in another tab so you can keep editing.
- **Visit requests** lets you filter by status, search by renter or PG, and add an optional note before confirming a decline. Mark accepted visits complete to enable renter reviews.
- **Reviews** lets you select a rating and search recent feedback by property, name or comment.
- **Verification** manages business and renter contact details. **Account** manages your personal profile. **Plans** shows the available plans and directs enquiries to support while online payments are unavailable.
- **Notifications** can show only unread updates. **Help and support** includes instructions for common tasks and a contact form.

The owner layout and styles live in `apps/mobile/src/owner`. The export step in `scripts/web-meta.mjs` adds the styles to the owner HTML entry. Rebuild with `npm run web:build` after making changes to the web interface.

## Public pages and privacy

The Node web server resolves canonical and Open Graph URLs from the validated portal origin. Only the production renter site advertises a sitemap. Its entries come from `publicPages` in `packages/shared/src/web-portals.mjs`. Queries and private return URLs are excluded. The homepage, unfiltered search, help, deletion instructions and legal information are the initial public routes. Individual listing previews are excluded until publication status can be checked before sending HTML.

The owner and admin sites, private renter routes, APIs and non-production pages use noindex directives. Every site serves `/robots.txt`. Non-production and private sites return 404 for `/sitemap.xml`. A known route for another portal redirects home. An unknown route returns 404. Authentication and data access are enforced separately by Fastify. See [Google's indexing guidance](https://developers.google.com/search/docs/crawling-indexing/block-indexing) and the [OWASP HTTP headers guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html).

Deploy the server and matching web export together after approval. For rollback restore the preceding server and export together, restart the web process and check all three origins. These web changes require no schema changes.

## Local development

Use Node 22 or newer with the repository dependencies installed. Follow the [database setup](../README.md) for an isolated local database. The startup checks require current migrations and a restricted runtime login when two logins are configured. The launcher never migrates or changes grants.

1. Set `APP_ENV=local`, `PORT=3000` and `API_PORT=4000`. Both processes need the same web port. Leave `WEB_PORTAL` unset. Use the same host each time you access a given site.
2. Run `npm run web:build` after edits. Once it has finished, run `npm run dev` from the repository root. The launcher builds missing HTML files, starts a local API if needed and serves all three addresses. A separately started API must have the same code, database and port settings.
3. Use one browser profile with three tabs. Local development uses the browser's loopback handling for localhost and its subdomains. If local DNS needs explicit mapping, map the exact three names to 127.0.0.1. Using three different ports on localhost would not isolate cookies.
4. Use the [demo accounts](../README.md#demo-accounts-for-isolated-local-testing) only on a seeded disposable copy. Each email belongs to one role, including pending signups. The admin site has no signup. The renter site's **List your PG** link opens the owner site without carrying credentials.

An optional, ignored `.env.web.local` file selects a separate migrated database and uploads directory when the launcher starts the local API. It takes only `DATABASE_NAME` (a name starting with `findnearpg_`) and `UPLOAD_DIR` (the absolute path to the matching copy). It reuses both loopback logins from the local environment. Explicit database URLs supplied by the caller take precedence. This setting does not change the target of standalone API, migration, seed or test commands. Stop any existing API before switching copies.

## Browser and mobile sessions

Each HTML entry identifies its portal. The web server checks the Host and selects the entry page before serving a route. The API independently checks the exact host, the origin on mutations, the web request marker, the authenticated user's role and the requested operation. Both the proxy and API require the same host mapping. The router filters return URLs and restricts authenticated previews to the current portal. Account verification and password recovery check the account role before changing credentials.

Web traffic uses relative `/api` paths. The browser stores a marker and a separate HttpOnly cookie per host. HTTPS deployments use Secure, SameSite=Strict and the `__Host-` cookie prefix, with Path=/ and no Domain attribute. Keep the cookies host-only as described in [MDN's cookie reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie). The database stores a token hash scoped to the portal. Old single-site cookies are ignored, so users must sign in again on the new sites. Normal logout revokes the current session. Password reset revokes that account's existing sessions, including other devices.

The [two installed apps](MOBILE_APPS.md) have separate, role-specific bearer sessions and secure storage. Give native builds their own API authority, such as `api.findnearpg.com`, routed to Fastify. Preserve the mobile client header. The three web hosts accept cookie authentication. Keep the mobile API separate from those web ingress routes and never forward a web request under the internal API hostname.

## Deployment preparation

1. After deployment approval, point the apex, owner and admin DNS records at the HTTPS ingress. Provision a certificate covering the apex and both subdomains. Configure the mobile API hostname separately. Use separate domains and credentials for staging.
2. Build once with `npm ci` and `npm run web:build` in a clean build job without local dotenv files. Leave the local development inbox disabled. Package the complete `apps/mobile/dist` directory, `scripts/serve-web.mjs`, `scripts/portal-pages.mjs`, `scripts/app-downloads.mjs` and `packages/shared/src/web-portals.mjs` in their original relative locations. The export contains the three HTML entry points, shared assets and a generated `app-downloads.json`. Restart the web process after replacing the export so the active download list matches the pages. Route downloads through this server to preserve the portal restrictions.
3. For a same-machine deployment, set `API_HOST=127.0.0.1` and `API_PORT=4000` and run Fastify separately with `npm run api:start`. Follow [the release runbook](RELEASE.md) for protected configuration, database checks, mail and durable storage. Set the same `WEB_DOMAIN=findnearpg.com` and `APP_ENV` on the API and web processes. Configure the API's `CORS_ORIGINS` with the three exact HTTPS origins. Trust only the actual proxy addresses. Keep API credentials out of the web process.
4. Start `node scripts/serve-web.mjs` with explicit environment settings `APP_ENV=staging` or `APP_ENV=production`, `WEB_DOMAIN`, `WEB_HOST=127.0.0.1`, `PORT=3000` and `API_PORT=4000`. Hosted web processes require a built export and never start the API. To deploy separately on the same machine, run three processes with `WEB_PORTAL=tenant`, `WEB_PORTAL=owner` and `WEB_PORTAL=admin` on different internal ports. Point each ingress host to its corresponding port. Unrecognized hosts return HTTP 421.
5. Adapt the [NGINX example](operations/portals.nginx.conf.example) to the installation. Preserve the external Host, overwrite forwarding headers at the trusted edge, and disable caching of authenticated responses. See the [NGINX proxy header reference](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header). Validate the configuration and certificates on the target before routing traffic. Never rewrite cookies to a parent domain.
6. Verify all three login and logout journeys, wrong-site attempts, recovery, protected photos and direct links on staging. Confirm the public listing flow still works after moderation. Keep a matching last-known-good API, static export and proxy configuration for rollback. Switch them together and recheck sessions.

## Automated checks

Run `npm run typecheck` and `npm run lint`. Run `npm test` only against the dedicated disposable loopback `findnearpg_test` database as documented in the README. Use a different seeded disposable database and uploads directory for the [browser tests](../README.md#browser-regression-tests). The browser suite uses all three hostnames on the same port. It exercises simultaneous login, independent logout, role-specific signup, password reset, owner and admin navigation, approval, visits and reviews. It changes fixture data. Never run it against a shared environment.
