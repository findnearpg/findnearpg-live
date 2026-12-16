# FindNearPG

FindNearPG is a mobile-first way to find and shortlist paying-guest (PG) rooms in Bengaluru, request a visit, and let verified owners manage listings through moderation.

The renter and owner apps share a Fastify API backed by Supabase Postgres. The API handles authentication, file access and booking requests. Only the server connects to Postgres. Administration is web-only.

See [Android and iOS setup](docs/MOBILE_APPS.md), [the three web portals](docs/WEB_PORTALS.md) and [map search and location privacy](docs/HEXAGON_DISCOVERY.md).

Follow the [project engineering standards](AGENTS.md) for changes and verification. Keep browser tests on an isolated local database with separate uploads.

See the [audit](docs/AUDIT.md), [web and mobile checks](docs/PORTAL_AND_APP_CHECKS.md), [delivery report](docs/DELIVERY.md) and [release runbook](docs/RELEASE.md).

## Repository layout

```
apps/mobile      Expo app (Android + iOS compatible, web export for previews)
apps/api         Fastify API, SQL migrations, seed scripts, integration tests
apps/edge        Cloudflare Worker for the API
apps/site-edge   Cloudflare Worker for the web portals
packages/shared  Zod contracts, labels and shared types
scripts          serve-web.mjs: portal routing and same-origin /api proxy on each site
docs             Setup, verification, operations and release procedures
```

## Connect the API to Supabase

Use Node 22+ and npm. A local PostgreSQL server is only needed for integration tests or offline development.

1. Install dependencies at the repository root:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env` if it doesn't exist. The template points at loopback. Create a disposable local development database and generate a unique `AUTH_SECRET` for the API.

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   For authorized staging, follow [the release runbook](docs/RELEASE.md) and configure both database logins, their secrets and the explicit schema in the server environment. Keep credentials out of Expo settings, logs and version control.

   The API validates the server certificate with [Supabase's root CA](https://supabase.com/docs/guides/platform/ssl-enforcement) in `apps/api/db/prod-ca-2021.crt`. If the direct host is unreachable over IPv6, use the [Session pooler URI](https://supabase.com/docs/guides/database/connecting-to-postgres) on port 5432 from the project's Connect panel. Preserve its `postgres.<project-ref>` username. The API sets a schema search path per connection and requires session mode.

3. Install the tables, functions, policies and plan definitions.

   ```bash
   npm run db:migrate
   ```

   Local migrations default to `public`. Set `DATABASE_SCHEMA=findnearpg` for a fresh private schema. Keep it outside the Data API's exposed schemas. The migration login needs permission to create the schema and the restricted roles. User transactions switch to `findnearpg_api` for row-level security. Existing local data and uploaded files are not copied by this command.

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

Local development writes OTPs to a mail sink accessible through `/api/dev/outbox`. Staging and production require SMTP and disable the development inbox.

## Checks

```bash
npm run typecheck              # API + shared + mobile TypeScript
npm test                       # API integration suite (uses an isolated findnearpg_test database)
npm run web:build              # Expo web export
```

Use a disposable loopback cluster. Set `TEST_DATABASE_URL` and `TEST_APP_DATABASE_URL` to the same host, port and `findnearpg_test` database using separate logins. The suite recreates that database. The first login needs database and role creation privileges. After migrating a separate local development database on that cluster, provision the second login as a restricted member of `findnearpg_runtime` using local authentication. Keep both test URLs separate from hosted configuration.

`npm run lint` runs ESLint 10 with `eslint.config.mjs` (TypeScript + React Hooks rules).

## Browser regression tests

Use a separate local PostgreSQL instance with a disposable database and upload directory. The tests create real accounts, listings, support tickets, visits and reviews. Run `npm run db:setup` only on that loopback database. For a second run, use `npm run db:seed:reset` there to restore the fixture accounts. It intentionally removes their demo history.

1. Set `APP_ENV=local`, `PORT=3312`, `API_PORT=4312` and `CORS_ORIGINS=http://localhost:3312,http://owner.localhost:3312,http://admin.localhost:3312` for the preview process. Explicitly supply the disposable database URLs and upload directory. Leave SMTP disabled for this test. Keep database credentials in the server environment only.
2. Run `npm run web:build` and then `npm run dev`. If an export exists, the preview uses it until rebuilt.
3. In a second terminal, set `E2E_DISPOSABLE=1`. Set `PW_CHANNEL=msedge` for installed Edge or install the Playwright browser using `npx playwright install chromium`. Run `npm run test:e2e`. Use `E2E_PORT` to override 3312.
4. Stop the preview. Destroy disposable databases and uploads according to the local test policy. The API suite has a different reset target, `findnearpg_test`.

## Cloudflare deployments from GitHub

Push to `main` or open **Actions → Deploy FindNearPG to Cloudflare → Run workflow** on `main`. Check both jobs on the run page.

1. **verify** checks the code, tests the API against a disposable local PostgreSQL service, runs Worker tests and builds the website and API. It never connects to the production database.
2. **deploy** runs after verification when both Hyperdrive IDs are configured. It publishes the API first and checks the database-backed health and search responses. Only then does it publish the renter, owner and administrator sites and check each homepage and proxied health endpoint.

A skipped **deploy** means the live sites have not changed. In **Settings → Secrets and variables → Actions**, configure repository secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `MAIL_FROM`, and repository variables `FINDNEARPG_ADMIN_HYPERDRIVE_ID` and `FINDNEARPG_RUNTIME_HYPERDRIVE_ID`. Set `MAIL_FROM` to the same sender as the API Worker. Use two separate Hyperdrive configurations with caching disabled and distinct PostgreSQL logins. Both logins must default to the private `findnearpg, pg_temp` search path. Keep `AUTH_SECRET`, `EMAIL_USER` and `EMAIL_PASSWORD` in the API Worker's secrets.

The workflow does not change the production schema or seed the database. If a live check fails, inspect the failing step and the Worker's logs. Earlier deployment steps may already be live. Use the affected Worker's **Deployments** page to restore its last working version and verify the endpoints again.

## Release scope

FindNearPG supports discovery, verified owner contact and visit requests. Plans are informational. Payments, automatic plan activation, push notifications and live chat are outside this release. The API handles authentication and serves photos from a restricted volume. See the [release checklist](docs/RELEASE.md) before using a shared environment.

## Product rules

- Public search shows approved, non-archived listings only.
- New listings and content edits require admin approval; availability updates are validated on the server.
- A visit request captures the displayed rent, blocks duplicates and reserves no capacity; accepting a request is transactional.
- Owner phone and WhatsApp appear only after the owner is verified.
- Bookings, shortlists and reviews require sign-in; reviews require a completed visit.
