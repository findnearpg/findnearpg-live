# FindNearPG

FindNearPG is a mobile-first way to find and shortlist paying-guest (PG) rooms in Bengaluru, request a visit, and let verified owners manage listings through moderation.

The renter and owner apps share a Fastify API backed by PostgreSQL. The API handles authentication, listing data and booking requests. Only the server connects to PostgreSQL. Administration is web-only. Local image bytes live in a private directory, with metadata and visibility enforced through PostgreSQL and Fastify.

See [local setup and recovery](docs/LOCAL_SETUP.md) and the [website verification report](docs/LOCAL_VERIFICATION.md). On the configured PC, use `npm run dev:supabase` for the connected preview. Website changes there persist in Supabase and uploaded files stay on this PC. Use `npm run dev` for the separate loopback database. Stop one before opening the other on port 3000. Never point automated tests at Supabase.

See [Android and iOS setup](docs/MOBILE_APPS.md), [the three web portals](docs/WEB_PORTALS.md) and [map search and location privacy](docs/HEXAGON_DISCOVERY.md).

Follow the [project engineering standards](AGENTS.md) for changes and verification. Keep browser tests on an isolated local database with their own image directory.

See the [audit](docs/AUDIT.md), [web and mobile checks](docs/PORTAL_AND_APP_CHECKS.md), [delivery report](docs/DELIVERY.md) and [release runbook](docs/RELEASE.md).

## Repository layout

```
apps/mobile      Expo app (Android + iOS compatible, web export for previews)
apps/api         Fastify API, SQL migrations, seed scripts, integration tests
packages/shared  Zod contracts, labels and shared types
scripts          serve-web.mjs: portal routing and same-origin /api proxy on each site
docs             Setup, verification, operations and release procedures
```

## Connect the API to PostgreSQL

Use Node 22+ and npm. The API requires a PostgreSQL-compatible database.

1. Install dependencies at the repository root:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local`. The template points at loopback. Set `DATABASE_URL`, create a disposable local database and generate a unique `AUTH_SECRET` for the API.

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Set `LOCAL_UPLOAD_DIR` to a private absolute directory for this database. For a hosted environment, set `DATABASE_URL` and `APP_DATABASE_URL` to distinct database logins, set `DATABASE_SCHEMA`, and use `sslmode=verify-full` in both PostgreSQL URLs. Keep credentials in the server's private environment only.

3. Install the tables, functions, policies and plan definitions.

   ```bash
   npm run db:migrate
   ```

   The template selects `DATABASE_SCHEMA=findnearpg` for a private schema. Legacy loopback configurations without a schema default to `public`. The initial migration login needs permission to create the schema and restricted roles. User transactions switch to `findnearpg_api` for row-level security. Existing rows and separate image objects are not copied by this command.

   Use `npm run db:seed` only on a disposable loopback database with `APP_ENV=local`. It adds accounts with known passwords. Keep `APP_ENV=local` for private development only.

4. Start the API and the app:

   ```bash
   npm run dev        # starts the local API and the three websites
   ```

   Open [Renters](http://localhost:3000), [Owners](http://owner.localhost:3000) and [Admins](http://admin.localhost:3000) in separate tabs. Each site has its own session. Use a different email for each role. Owner signup is available on the owner site. An operator provisions admins.

   Rebuild with `npm run web:build` after frontend changes. See [web portals](docs/WEB_PORTALS.md) for local host mapping and independent processes.

   Check [health](http://localhost:3000/api/health) and [plans](http://localhost:3000/api/plans). The plans endpoint should return three plans on a new database. Use `npm run api` to run Fastify alone. For a phone or emulator:

   ```bash
   npm run mobile
   ```

   The app calls `http://10.0.2.2:4000/api` on Android emulators by default. The iOS simulator uses loopback. On an Android USB device, use `adb reverse tcp:4000 tcp:4000` and set `EXPO_PUBLIC_API_URL=http://127.0.0.1:4000` in the development build environment. Enable the development inbox UI only with `EXPO_PUBLIC_APP_ENV=local` against an isolated local database. Distributed mobile builds require a new HTTPS API origin before they can be built.

## Demo accounts for isolated local testing

| Role   | Email                     | Password         |
| ------ | ------------------------- | ---------------- |
| Renter | `tenant@findnearpg.test`  | `TenantDemo123!` |
| Owner  | `priya@findnearpg.test`   | `OwnerDemo123!`  |
| Owner  | `arjun@findnearpg.test`   | `OwnerDemo123!`  |
| Admin  | `admin@findnearpg.test`   | `AdminDemo123!`  |

Every seeded listing is flagged `is_demo` and marked in the app. Photos in `apps/api/db/seed-assets` are licensed stock images (see `CREDITS.md`). The admin row is for isolated automated tests. Its password alone cannot sign in. Demo inventory is never seeded in production.

## Verification and password reset emails

With no SMTP credentials, local development writes codes to `/api/dev/outbox`. Keep `SMTP_URL` and `EMAIL_PASSWORD` empty during browser tests. Staging and production disable the development inbox.

For Gmail, use the full account address as `EMAIL_USER` and a separate [Google App Password](https://support.google.com/accounts/answer/185833) as `EMAIL_PASSWORD`. Enable 2-Step Verification first. Keep both in the server's private environment. Leave `SMTP_URL` empty. The API connects to `smtp.gmail.com` over TLS on port 465 and sends as `FindNearPG <EMAIL_USER>`. An explicit `SMTP_URL` selects the alternative SMTP transport and uses `MAIL_FROM`.

Before release, check verification and password reset in a controlled inbox. Confirm the sender, expiration, single use and [Gmail sending limits](https://support.google.com/mail/answer/22839). If a send times out, check the inbox before requesting another code.

## Google sign-in

The renter and owner sites and apps can use [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) or email. The administrator portal requires the approved Google identity followed by the administrator password. Recovery requires the same Google step. Provision the verified admin account separately and match its email to the server's `ADMIN_GOOGLE_EMAIL`.

1. Create a separate **Web application** OAuth client in Google Cloud for each environment. Configure the consent screen for OpenID, email and profile, and add controlled test accounts when the client is in testing.
2. For the three local websites register **one** authorized redirect URI, `http://localhost:3000/auth/sign-in`. If configuring JavaScript origins, use `http://localhost:3000`. Match the actual web port and omit the trailing slash. Google rejects subdomains of localhost in this console. Keep the owner and admin websites on their own hosts. The local web server forwards the callback to the initiating portal, where the original tab verifies state. The API checks the signed origin and PKCE verifier before exchanging the code. Hosted web clients still require each site's own exact HTTPS sign-in callback. See [Google's redirect rules](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation).

3. For local Node set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the private root `.env.local` and restart the API. Keep both out of Expo variables and keep callback queries out of access logs.
4. Coordinate migration `014_google_signin.sql` and the API release in the same authorized window. Check the target and backup first. The API verifies the exact migration ledger. Rebuild both native apps for the new browser module. Test callback handling in installed builds with the existing `findnearpg` and `findnearpg-owner` schemes. Test cancellation, sign-in, return navigation, logout and role isolation with controlled accounts.
5. To disable Google sign-in, remove the client ID from the API configuration and roll out the configuration change. Keep the account bindings and migration intact. Before reverting to a pre-014 API, follow the coordinated database recovery procedure in [the rollback runbook](docs/ROLLBACK_RUNBOOK.md). Preserve and reconcile any accounts created after the backup.

Only verified Gmail or Google Workspace identities can use this flow. A matching verified account in the same role retains its password. A pending signup loses its unverified password and old codes. A Google-only user can set a password through email recovery, including from the account deletion form. Owner profile review is unchanged.

## Checks

```bash
npm run typecheck              # API + shared + mobile TypeScript
npm test                       # API integration suite (uses an isolated findnearpg_test database)
npm run web:build              # Expo web export
```

Use a disposable loopback cluster. Set `TEST_DATABASE_URL` and `TEST_APP_DATABASE_URL` to the same host, port and `findnearpg_test` database using separate logins. The suite recreates that database. The first login needs database and role creation privileges. After migrating a separate local development database on that cluster, provision the second login as a restricted member of `findnearpg_runtime` using local authentication. Keep both test URLs separate from hosted configuration.

`npm run lint` runs ESLint 10 with `eslint.config.mjs` (TypeScript + React Hooks rules).

## Browser regression tests

### Mobile home-screen web app

On the HTTPS website, use the browser menu's **Install app / Add to Home screen** on Android, or **Share → Add to Home Screen** in Safari on iPhone. Launch the saved FindNearPG icon to open in the browser's supported full-screen app mode (standalone fallback). Ordinary browser tabs retain browser controls. Each portal has its own installation identity and opens on its own origin. The web app requires a connection; it does not cache private pages or API responses for offline use. Verify installation and safe areas on physical Android and iPhone devices before release.

Use a separate local PostgreSQL instance with a disposable database. The tests create accounts, listings, support tickets, visits and reviews. Set a fresh absolute `LOCAL_UPLOAD_DIR`, a newly generated test-only `AUTH_SECRET` and `ADMIN_GOOGLE_EMAIL=admin@findnearpg.test` in the preview and Playwright shells. The test runner signs only the isolated identity fixture. The API validates the proof, password and cookie. Run `npm run db:setup` only on that loopback database. Prefer a fresh database and directory for each browser run.

1. Set `APP_ENV=local`, `PORT=3312`, `API_PORT=4312` and `CORS_ORIGINS=http://localhost:3312,http://owner.localhost:3312,http://admin.localhost:3312` for the preview process. Explicitly supply the disposable database URLs. Leave SMTP disabled for this test. Keep database credentials in the server environment only.
2. Run `npm run web:build` and then `npm run dev`. If an export exists, the preview uses it until rebuilt.
3. In a second terminal, set `E2E_DISPOSABLE=1`. Set `PW_CHANNEL=msedge` for installed Edge or install the Playwright browser using `npx playwright install chromium`. Run `npm run test:e2e`. Use `E2E_PORT` to override 3312.
4. Stop the preview and destroy the disposable database according to the local test policy. The API suite has a different reset target, `findnearpg_test`.

## Hosting and image storage

The working tree contains a verification workflow. Remote hosting state has not been checked. The explicit local Supabase profile uses the same API as isolated development. Local disk storage is limited to the local process. A distributed release needs its own private storage adapter and HTTPS origins.

## Release scope

FindNearPG supports discovery, verified owner contact and visit requests. Plans are informational. Payments, automatic plan activation, push notifications and live chat are outside this release. Missing image storage returns an explicit service error. See the [release checklist](docs/RELEASE.md) before using a shared environment.

## Product rules

- Public search shows approved, non-archived listings only.
- New listings and content edits require admin approval; availability updates are validated on the server.
- A visit request captures the displayed rent, blocks duplicates and reserves no capacity; accepting a request is transactional.
- Owner phone and WhatsApp appear only after the owner is verified.
- Bookings, shortlists and reviews require sign-in; reviews require a completed visit.
