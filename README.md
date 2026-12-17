# FindNearPG

FindNearPG is a mobile-first way to find and shortlist paying-guest (PG) rooms in Bengaluru, request a visit, and let verified owners manage listings through moderation.

The renter, owner and administrator websites share a Fastify API backed by Cloudflare D1. The API handles authentication, file access and booking requests. The Node.js API uses a local SQLite database for development and tests. The existing hosted Supabase project is retained as a fallback and is no longer connected by this code.

See [Android and iOS setup](docs/MOBILE_APPS.md), [the three web portals](docs/WEB_PORTALS.md) and [map search and location privacy](docs/HEXAGON_DISCOVERY.md).

Follow the [project engineering standards](AGENTS.md) for changes and verification. Keep browser tests on an isolated local database with separate uploads.

See the [audit](docs/AUDIT.md), [web and mobile checks](docs/PORTAL_AND_APP_CHECKS.md), [delivery report](docs/DELIVERY.md) and [release runbook](docs/RELEASE.md).

## Repository layout

```
apps/mobile      Expo app (Android + iOS compatible, web export for previews)
apps/api         Fastify API, D1 schema, local seed scripts, integration tests
apps/edge        Cloudflare Worker for the API
apps/site-edge   Cloudflare Worker for the web portals
packages/shared  Zod contracts, labels and shared types
scripts          serve-web.mjs: portal routing and same-origin /api proxy on each site
docs             Setup, verification, operations and release procedures
```

## Set up the local D1 database

Use Node 22+ and npm. Local development uses Node's built-in SQLite support; Cloudflare Workers use the D1 binding.

1. Install dependencies at the repository root:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env` if it doesn't exist. The template points at a local SQLite file. Generate a unique `AUTH_SECRET` for the API.

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Keep the API secret out of Expo settings, logs and version control. Hosted Worker deployments receive D1 through the private `DB` binding; do not put D1 credentials or a database URL in a browser build.

3. Initialize the local schema and built-in plan definitions.

   ```bash
   npm run db:migrate
   ```

   This creates or updates only the local SQLite file named by `LOCAL_D1_FILE`. It does not connect to Cloudflare or copy existing Supabase data. To initialize an approved Cloudflare D1 database, use the Cloudflare CLI procedure in [the current D1 release notes](docs/RELEASE.md#current-d1-backend) after confirming the target database ID.

   Use `npm run db:seed` only on a disposable loopback database with `APP_ENV=local`. It adds accounts with known passwords. Keep `APP_ENV=local` for private development only.

4. Start the API and the app:

   ```bash
   npm run dev        # starts the local API and the three websites
   ```

   Open [Renters](http://localhost:3000), [Owners](http://owner.localhost:3000) and [Admins](http://admin.localhost:3000) in separate tabs. Each site has its own session. Use a different email for each role. Owner signup is available on the owner site. An operator provisions admins.

   Rebuild with `npm run web:build` after frontend changes. See [web portals and deployment](docs/WEB_PORTALS.md) for local database copies, host mapping, independent processes and HTTPS configuration.

   Check [health](http://localhost:3000/api/health) and [plans](http://localhost:3000/api/plans). The plans endpoint should return three plans on a new database. Use `npm run api` to run Fastify alone. For a phone or emulator:

   ```bash
   npm run mobile
   ```

   The app calls `http://10.0.2.2:4000/api` on Android emulators by default. The iOS simulator uses loopback. On an Android USB device, use `adb reverse tcp:4000 tcp:4000` and set `EXPO_PUBLIC_API_URL=http://127.0.0.1:4000` in the development build environment. Enable the development inbox UI only with `EXPO_PUBLIC_APP_ENV=local` against an isolated local database.

## Demo accounts for isolated local testing

| Role   | Email                     | Password         |
| ------ | ------------------------- | ---------------- |
| Renter | `tenant@findnearpg.test`  | `TenantDemo123!` |
| Owner  | `priya@findnearpg.test`   | `OwnerDemo123!`  |
| Owner  | `arjun@findnearpg.test`   | `OwnerDemo123!`  |
| Admin  | `admin@findnearpg.test`   | `AdminDemo123!`  |

Every seeded listing is flagged `is_demo` and marked in the app. Photos in `apps/api/db/seed-assets` are licensed stock images (see `CREDITS.md`), not photos of the demo properties. Demo inventory is never seeded in production.

## Verification and password reset emails

With no SMTP credentials, local development writes codes to `/api/dev/outbox`. Keep `SMTP_URL` and `EMAIL_PASSWORD` empty during browser tests. Staging and production disable the development inbox.

For Gmail, use the full account address as `EMAIL_USER` and a separate [Google App Password](https://support.google.com/accounts/answer/185833) as `EMAIL_PASSWORD`. Enable 2-Step Verification first. Keep both in the API Worker's encrypted secrets or the Node server's private environment. Leave `SMTP_URL` empty. The API connects to `smtp.gmail.com` over TLS on port 465 and sends as `FindNearPG <EMAIL_USER>`. An explicit `SMTP_URL` selects the alternative SMTP transport and uses `MAIL_FROM`.

Before release, check verification and password reset in a controlled inbox. Confirm the sender, expiration, single use and [Gmail sending limits](https://support.google.com/mail/answer/22839). If a send times out, check the inbox before requesting another code.

## Google sign-in

The renter and owner sites and apps can use [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect). The administrator portal uses its existing password flow. Google sign-in stays hidden until the API has both settings below. Email sign-in continues to work independently.

1. Create a separate **Web application** OAuth client in Google Cloud for each environment. Configure the consent screen for OpenID, email and profile, and add controlled test accounts when the client is in testing.
2. Register these four exact redirect URIs for the current preview. For another environment use its own renter and owner origins. Local web development normally uses `http://localhost:3000/auth/sign-in` and `http://owner.localhost:3000/auth/sign-in`. Use an approved HTTPS testing origin if the provider rejects a local host.

   | Client | Authorized redirect URI |
   | --- | --- |
   | Renter web | `https://www.rajesh-tv-163ff7a3.workers.dev/auth/sign-in` |
   | Owner web | `https://owner.rajesh-tv-163ff7a3.workers.dev/auth/sign-in` |
   | Renter app | `https://www.rajesh-tv-163ff7a3.workers.dev/api/auth/google/native` |
   | Owner app | `https://owner.rajesh-tv-163ff7a3.workers.dev/api/auth/google/native` |

3. For local Node set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the private root `.env.local` and restart the API. For an approved Worker release set the GitHub Actions variable `GOOGLE_CLIENT_ID` and the API Worker's encrypted secret `GOOGLE_CLIENT_SECRET`. Keep both out of Expo variables. The client ID enables the secret binding at build time. Keep callback queries out of access logs.
4. The D1 schema includes the Google account fields. For an approved website release, verify the intended D1 schema digest and API Worker, then test callback handling on both renter and owner websites, including cancellation, sign-in, return navigation, logout and role isolation with controlled accounts. Native callback acceptance belongs to the later mobile phase.
5. To disable Google sign-in, remove the client ID from the API configuration and roll out the configuration change. Preserve existing account bindings. Before reverting the API, keep its D1 schema compatible and reconcile any accounts created since the last reviewed backup.

Only verified Gmail or Google Workspace identities can use this flow. A matching verified account in the same role retains its password. A pending signup loses its unverified password and old codes. A Google-only user can set a password through email recovery, including from the account deletion form. Owner profile review is unchanged.

## Checks

```bash
npm run typecheck              # API + shared + mobile TypeScript
npm test                       # API integration suite (uses isolated in-memory SQLite)
npm run web:build              # Expo web export
```

Tests use an isolated in-memory SQLite database. Browser tests use a separate disposable SQLite file and upload directory.

`npm run lint` runs ESLint 10 with `eslint.config.mjs` (TypeScript + React Hooks rules).

## Browser regression tests

### Mobile home-screen web app

On the HTTPS website, use the browser menu's **Install app / Add to Home screen** on Android, or **Share → Add to Home Screen** in Safari on iPhone. Launch the saved FindNearPG icon to open in the browser's supported full-screen app mode (standalone fallback). Ordinary browser tabs retain browser controls. Each portal has its own installation identity and opens on its own origin. The web app requires a connection; it does not cache private pages or API responses for offline use. Verify installation and safe areas on physical Android and iPhone devices before release.

Use a separate local SQLite file with a disposable upload directory. The tests create fixture accounts, listings, support tickets, visits and reviews. Run `npm run db:setup` only with that disposable `LOCAL_D1_FILE`. For a second run, use `npm run db:seed:reset` to restore the fixture accounts. It intentionally removes their demo history.

1. Set `APP_ENV=local`, `PORT=3312`, `API_PORT=4312`, `LOCAL_D1_FILE` to a disposable SQLite file, `UPLOAD_DIR` to a separate disposable directory, and `CORS_ORIGINS=http://localhost:3312,http://owner.localhost:3312,http://admin.localhost:3312` for the preview process. Leave SMTP disabled for this test.
2. Run `npm run web:build` and then `npm run dev`. If an export exists, the preview uses it until rebuilt.
3. In a second terminal, set `E2E_DISPOSABLE=1`. Set `PW_CHANNEL=msedge` for installed Edge or install the Playwright browser using `npx playwright install chromium`. Run `npm run test:e2e`. Use `E2E_PORT` to override 3312.
4. Stop the preview. Destroy the disposable SQLite file and uploads according to the local test policy. The API suite uses its own in-memory database.

## Cloudflare deployments from GitHub

Pushes to `main` and pull requests run verification only. For an approved release, use **Actions → Deploy FindNearPG to Cloudflare → Run workflow** on `main`, select the deployment option and obtain the required production environment review. See [release gates](docs/RELEASE.md).

1. **verify** checks advisories, lint, types, APIs, both Workers and the exported website. It checks initial asset sizes with `node scripts/check-web-budget.mjs`. It seeds a disposable SQLite file, rehearses a paired database and uploads restore, and runs Playwright in three browsers.
2. **deploy** requires manual dispatch, successful verification and the production D1 database ID. Before changing a Worker, it checks the schema digest, first administrator, and approved non-demo listing inventory. A new empty D1 has plans but no users or listings, so it is not ready for a live API cutover. After approval, deployment checks health, inventory, preview crawler exclusions, search, all three portals and proxied health. Retain the independent inventory and acceptance review.

A skipped **deploy** means the live sites have not changed. In **Settings → Secrets and variables → Actions**, configure repository secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `MAIL_FROM`, and the repository variable `FINDNEARPG_D1_ID` for the intended database. Set `MAIL_FROM` to the verified sender. Keep `AUTH_SECRET`, `EMAIL_USER` and `EMAIL_PASSWORD` in the API Worker's secrets.

The workflow does not change the production schema or seed the database. If a live check fails, inspect the failing step and the Worker's logs. Earlier deployment steps may already be live. Use the affected Worker's **Deployments** page to restore its last working version and verify the endpoints again.

## Release scope

FindNearPG supports discovery, verified owner contact and visit requests. Plans are informational. Payments, automatic plan activation, push notifications and live chat are outside this release. The API handles authentication and serves photos from a restricted volume. See the [release checklist](docs/RELEASE.md) before using a shared environment.

## Product rules

- Public search shows approved, non-archived listings only.
- New listings and content edits require admin approval; availability updates are validated on the server.
- A visit request captures the displayed rent, blocks duplicates and reserves no capacity; accepting a request is transactional.
- Owner phone and WhatsApp appear only after the owner is verified.
- Bookings, shortlists and reviews require sign-in; reviews require a completed visit.
