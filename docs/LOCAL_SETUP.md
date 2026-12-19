# FindNearPG local setup and recovery

## Architecture decision · 17 December 2026

Use the existing Fastify API, node-postgres and migrations 001–016 in the private
`findnearpg` schema. Only Fastify connects to PostgreSQL. The Expo Router app
serves three web origins and two native variants. Keep password, Google OIDC,
email verification, session revocation and file authorization in Fastify.
Supabase Auth, Data API grants and a public photo bucket are unnecessary.
The connected preview uses the confirmed Supabase project. The standalone
development profile and all automated tests use separate loopback PostgreSQL databases.

Use `DATABASE_URL` for privileged server work and a separate `APP_DATABASE_URL`
for requests. Set `DATABASE_SCHEMA=findnearpg`, `APP_ENV=local` and a random
`AUTH_SECRET`. Keep these in a protected ignored server file. Use an absolute
`LOCAL_UPLOAD_DIR` outside the web export on loopback only. Each database needs
its own directory. Private files remain behind the existing RLS-checked API and
Sharp processing. Back up the directory and database together. Local files do
not provide distributed storage or automatic replication.

H3 and the SQL distance fallback support local discovery without PostGIS.
Migration 012 uses an optional spatial index when PostGIS is already installed
in `extensions`. The reverted D1 implementation and SQLite snapshot are not
runtime dependencies. No MySQL migration is needed.

No verified historical listing and upload pair has been identified. Local QA
dumps, stock images and an isolated legacy SQLite account are not a verified
production backup. Preserve originals privately. Do not import sessions, codes,
demo data or unresolved identities into a new project.

## Hosted prerequisites

Confirm the organization, project reference, environment and region. Inspect
existing objects, grants, policies, extensions, user counts and buckets before
any write. Back up existing data and rehearse recovery on an isolated copy.
Use a [direct or session connection](https://supabase.com/docs/guides/database/connecting-to-postgres)
on port 5432 with verified TLS and the dashboard CA if necessary. Transaction
pooling cannot preserve this app's per-connection search path. Keep the schema
outside the [exposed Data API schemas](https://supabase.com/docs/guides/api/securing-your-api).
Check inherited TEMP, CREATE and role grants before provisioning. The runtime
gate rejects broad privileges. Never change shared PUBLIC privileges blindly.

Supabase Free lists [1 GB file storage and 5 GB egress](https://supabase.com/pricing)
and a [50 MB maximum upload limit](https://supabase.com/docs/guides/storage/uploads/file-limits).
At 0.5–1 MB per image that is roughly 1,000–2,000 originals before overhead or
other objects. The API caps multipart uploads at 5 MiB. Repeated downloads can
exhaust egress sooner. No paid service or hosted storage is required for local QA.

## What runs where

| Component | Behavior and dependencies |
| --- | --- |
| Renter web, Android and iOS | Search, filters, details, shortlist, comparisons, saved searches, visits, reviews, support and profile. The device supplies optional location, the local place index suggests areas and Fastify queries PostgreSQL. |
| Owner web, Android and iOS | Signup, verification references, listings, room inventory, moderated changes, photos, contact details and visit decisions. Owners do not get moderator permissions. |
| Admin web | Google identity plus password, verification queue, listings, support, statistics, session and activity decisions. A verified administrator must already exist. There is no admin self-registration. |
| API | Fastify serves `/api`, validates shared Zod contracts and checks portal, origin and session scope. Browser sessions use host-only HttpOnly cookies. Native bearer credentials use SecureStore. Request transactions switch to `findnearpg_api` and set the user identity locally. |
| Worker tasks | The API cleans rate limits every ten minutes and retries pending account deletion every minute when storage is configured. In-app notifications use PostgreSQL. Native push needs separately configured project IDs, platform credentials, user permission and a private device registry. |
| Files and external services | Sharp validates JPEG, PNG and WebP, normalizes uploads and creates renditions. File routes check visibility before reading. SMTP delivers codes outside isolated tests. Google uses server-side OIDC. Phone and WhatsApp links require external handlers. Plans are informational. |

## Starting the profiles

Use Node 24 and npm from the repository root. Run `npm ci` after copying a checkout
so workspace links point here. Run `npm run web:build` after frontend changes.
The web host proxies same-origin API traffic. Local ports default to 3000 for
the sites and 4000 for Fastify. Use localhost, owner.localhost and admin.localhost.

* `npm run dev:supabase` uses ignored `.env.supabase.local`. Set `APP_ENV=local`,
  `LOCAL_SUPABASE_PROJECT_REF`, `LOCAL_UPLOAD_DIR`, `SUPABASE_PREVIEW_ENV`,
  `PUBLIC_API_URL`, `CORS_ORIGINS`, `PORT` and `API_PORT`. The external environment
  file holds the two PostgreSQL URLs, schema and unique API secret. The URLs use
  the exact direct project host, database postgres, port 5432, `sslmode=verify-full`
  and a URL-encoded `sslrootcert` path. The profile requires loopback listeners,
  SMTP and the restricted runtime login. It rejects disposable mode, debug mode,
  demo accounts and an already running API. Writes here persist in Supabase.
* `npm run dev` uses ignored `.env.local` and `.env`. The configured
  `LOCAL_POSTGRES_DIR` points to the isolated development cluster. If it is
  stopped, run the launcher first or start it with its `bin/pg_ctl -D data -l dev.log start`
  from the cluster directory before running migrations or tests.
* Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_GOOGLE_EMAIL`,
  `EMAIL_USER` and `EMAIL_PASSWORD` or `SMTP_URL` and `MAIL_FROM` server-only.
  Local test processes must override real SMTP and Google credentials with
  empty values. Only loopback database development exposes `/api/dev/outbox`.
* `npm run mobile` starts Metro. Select `EXPO_PUBLIC_APP_VARIANT=renter` or
  `owner` and the local API origin in `EXPO_PUBLIC_API_URL`. Keep push off
  during local QA. See [device setup](MOBILE_APPS.md). Admin is web-only.

## Database setup and rollback

The initial project contained only provider schemas and extensions. The API
uses its own migration ledger in the private schema. Supabase Auth initially
had zero users. Its email provider was enabled, auto-confirm, anonymous and
Google Auth were disabled. Those settings were left alone. Fastify's Google
login is independent. No Supabase buckets or storage policies were needed.

1. Review database ownership, direct connectivity and inherited permissions.
   Create distinct service, runtime and independent reader credentials using
   a secure provisioner. Never put a password in a migration. The service
   owns the schema, the app login inherits only `findnearpg_runtime` →
   `findnearpg_api`, and the reader has no app grants and defaults to read-only.
   Both groups are NOLOGIN. The service can SET ROLE to the API group.
2. For an empty project the bootstrap operator needs permission to create
   roles and schema and grant group membership for 001 and 009. Use the
   service as object owner. On the provisioned project the service needs no
   database-wide CREATE, CREATEROLE or superuser rights. The new project's
   inherited PUBLIC TEMP privilege was removed after explicitly retaining
   access for existing provider service logins. Do not replay database ACL
   changes on another host without inventorying its users and dependencies.
3. Run `npm run db:migrate` with the selected server profile, after confirming
   the exact target. The command defaults to the loopback profile on this PC.
   The runner uses a transaction and advisory lock, rejects a mismatched ledger
   and checks the role switch. Never seed the hosted database. Migration 015
   pins eight invoker search paths and combines the two account read policies
   with the same OR predicate. Deploy the corresponding startup checks together.
4. Run `npm run db:security:verify -- --json` and `npm run db:security:monitor -- --json`
   with a separate reader environment containing `SECURITY_DATABASE_URL`,
   `SECURITY_EXPECTED_HOST`, `SECURITY_EXPECTED_DATABASE`, `SECURITY_RUNTIME_ROLE`,
   `SECURITY_READER_ROLE`, `SECURITY_OWNER_ROLE` and `DATABASE_SCHEMA`.
   Never pass the reader credential to the app.
5. Quiesce writers and use matching-major `pg_dump -Fc --schema=findnearpg`
   through a secure connection profile. Save roles and grants separately.
   Copy the private upload directory to restricted storage and record SHA-256
   per file. Rehearse `pg_restore --exit-on-error` in a fresh isolated database
   with the correct roles. Compare ledger, row counts, checksums, reference
   paths and public/private visibility. Reconcile later writes and deletions
   before any cutover. Never restore over the source or reset a shared database.

## Recovery assessment

Three custom-format QA dumps each contained four test users, seven demo
listings and eight photo references. Eight older development image files
matched the stock assets by SHA-256. A read-only inventory of a stopped
cluster copy found ten app databases containing development and test data,
including automated listings without a demo flag. All account addresses were
on test, example or fixture domains. No verified production dataset was found.
The legacy local SQLite file has one unresolved account with one profile,
two document references, zero properties and zero property photos. Its session
and email-token rows must never be imported. Preserve it pending independent
ownership and provenance checks. No historical user, listing or upload was
restored. New accounts must register or use a supported recovery process.

## Checks

Run `npm run typecheck`, `npm run lint`, `npm audit`, `npm test`,
`npm run web:build` and `node scripts/check-web-budget.mjs`. See the
[README](../README.md#browser-regression-tests) for Playwright. The API reset
is limited to `findnearpg_test` on loopback. Use distinct test logins. For
browser tests use a separate disposable database with TEMP revoked from PUBLIC,
fresh uploads, a fresh auth secret and a test-only administrator identity.
Run `npm run db:setup` only there. Before opening the browser fixture, use
`node scripts/rehearse-restore.mjs` with disposable cluster administrator
rights and matching PostgreSQL tools on PATH. Then run the preview with
the normal app logins and `E2E_DISPOSABLE=1`, and run `npm run test:e2e`
with the same isolated test settings. Never share this test key with a live API.

For anonymous website rendering checks, use Node 24 and a separate, freshly
seeded loopback API with its own image folder. With `E2E_DISPOSABLE=1` and that
API listening on 4317, run the following from the root in two terminals.
Keep the same disposable flag in both terminals. This read-only website preview
uses a reserved invalid domain for metadata and only sends API requests to
loopback. Use the main preview for account and form submissions.

```sh
node scripts/serve-release-qa.mjs apps/mobile/dist 3318 http://127.0.0.1:4317
```

```sh
node scripts/check-public-catalogue.mjs 3318
node scripts/check-public-render.mjs 3318
node scripts/check-public-interactions.mjs 3318
node scripts/lighthouse-audit.mjs scripts/ci-lighthouse.json var/qa/website-lighthouse 3
node scripts/check-lighthouse.mjs var/qa/website-lighthouse/summary.json
```

For future hosting, review production origins, HTTPS, durable private photo
storage, backups, secrets, administrator access and deployment triggers
separately. See the [website verification report](LOCAL_VERIFICATION.md).
