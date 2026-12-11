# FindNearPG

FindNearPG is a mobile-first way to find and shortlist paying-guest (PG) rooms in Bengaluru, request a visit, and let verified owners manage listings through moderation.

The app is Expo + React Native + Expo Router in strict TypeScript. The backend is a Fastify API on PostgreSQL with migrations, row-level security and transactional booking rules. Contracts are shared between both.

## Repository layout

```
apps/mobile      Expo app (Android + iOS compatible, web export for previews)
apps/api         Fastify API, SQL migrations, seed scripts, integration tests
packages/shared  Zod contracts, labels and shared types
scripts          serve-web.mjs: static web export + /api proxy for one-origin previews
PLAN.md          phased build plan and verification notes
```

## Local setup

Requirements: Node 22+, PostgreSQL 15, npm.

1. Install dependencies at the repository root:

   ```bash
   npm install
   ```

2. Copy the environment template and set `DATABASE_URL`, `AUTH_SECRET`, `APP_ENV=local`, `PORT` and `API_PORT`:

   ```bash
   cp .env.example .env
   ```

3. Create the database and run migrations, then seed Bengaluru demo inventory:

   ```bash
   npm run migrate
   npm run seed
   ```

   The seed refuses to run when `APP_ENV=production`.

4. Start the API and the app:

   ```bash
   npm run api        # Fastify on http://localhost:4000
   npm run dev        # builds the Expo web export and serves it on http://localhost:3000
   ```

   `npm run dev` starts the API too when it is not already running, and proxies `/api` to it so the browser uses one origin. For a phone or emulator:

   ```bash
   npm run mobile
   ```

   The app calls `http://10.0.2.2:4000/api` on Android emulators by default; set `EXPO_PUBLIC_API_URL` to reach another host. iOS simulators use the same setting.

## Demo accounts (local and staging only)

| Role   | Email                     | Password         |
| ------ | ------------------------- | ---------------- |
| Renter | `tenant@findnearpg.test`  | `TenantDemo123!` |
| Owner  | `priya@findnearpg.test`   | `OwnerDemo123!`  |
| Owner  | `arjun@findnearpg.test`   | `OwnerDemo123!`  |
| Admin  | `admin@findnearpg.test`   | `AdminDemo123!`  |

Every seeded listing is flagged `is_demo` and marked in the app. Photos in `apps/api/db/seed-assets` are licensed stock images (see `CREDITS.md`), not photos of the demo properties. Demo inventory is never seeded in production.

Email and OTP delivery writes to a local mail sink. The verify screen can read the latest local code from `/api/dev/outbox`; that route returns 404 in production.

## Checks

```bash
npm run typecheck              # API + shared + mobile TypeScript
npm test                       # API integration suite (uses an isolated findnearpg_test database)
npm run web:build              # Expo web export
```

`npm test` runs from the repo root and loads `.env` itself (it points the suite at a separate
`findnearpg_test` database, reset on every run).

`npm run lint` runs ESLint 9 with `eslint.config.mjs` (TypeScript + React Hooks rules).

## Status and known gaps

- Verified on local Postgres 15 and the Expo web build on 11 Dec 2026: API suite 25/25, `npm run lint` clean, both typechecks clean, browser checks at 390/768/1440 px for guest search, listing detail, sign-in, shortlist, booking, owner dashboard/create, owner listing edit, owner plan, notifications, support, admin moderation, owner document review and stats.
- Phase 4 moderation path checked against the running API: owner submits a listing with a photo, admin approves it, guest search returns it, and another owner gets 404 on it for both read and write.
- Supabase project, Auth and Storage are not connected. The schema, policies and functions are written for Supabase Postgres but verified against local Postgres. Storage is a restricted local volume served from `/api/files`; swap in Supabase Storage before staging.
- No Android SDK in this environment and `dl.google.com` is unreachable, so there is no APK/AAB and no device run. Android build checks are not run.
- Owners can order photos, edit rooms and sharing prices, update availability and archive listings; edited content returns to moderation. Notifications cover moderation and booking events with read state and an unread badge.
- Online payments and automatic plan activation are not enabled; visit requests and owner contact are the release features.

## Product rules

- Public search shows approved, non-archived listings only.
- New listings and content edits require admin approval; availability updates are validated on the server.
- A visit request captures the displayed rent, blocks duplicates and reserves no capacity; accepting a request is transactional.
- Owner phone and WhatsApp appear only after the owner is verified.
- Bookings, shortlists and reviews require sign-in; reviews require a completed visit.
