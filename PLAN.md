# FindNearPG — build plan

The original plan and historical verification notes below are retained for context. See [12 December audit](docs/AUDIT.md) and [current delivery report](docs/DELIVERY.md) for the latest work and remaining release gates.

## Goal and users

FindNearPG is a native mobile app for finding and booking PG (paying-guest) rooms in Indian cities, launched for Bengaluru. Two audiences in one app: **tenants** (students and young professionals) who need to compare rooms by area, budget, gender policy and availability, and **owners** who list PGs and manage enquiries. Admins moderate owners and listings. "Working" means: an owner can create a listing from the app, an admin approves it, a guest finds it in search without an account, and a signed-in tenant saves it and sends a booking request — all persisted in Postgres.

## Scope

In scope
- Guest browse and search (city, area, gender policy, budget presets ₹5,000/₹10,000/₹15,000/₹20,000, sorting, pagination), listing details with photos, rooms, rent, availability, amenities, meals, reviews.
- Tenant: email OTP signup, email + password sign-in, password recovery, session restore, logout, saved properties (server-backed), booking requests with rent snapshot and capacity transaction, My Bookings, reviews after a completed visit, support, FAQ, policies.
- Owner: profile + verification submission, dashboard counts from backend, listing create/edit/archive with photo upload, rooms and per-sharing prices, availability updates, booking accept/decline/complete, notifications, informational plan screen.
- Admin: moderation queue for owners and listings with approve/reject + reason, archive, decision audit trail, stats.
- Demo inventory in local/staging only, hard-blocked in production.

Out of scope for this release (stated in the request)
- Online payments and automatic subscription activation; live chat. The owner plan screen is informational, plan data comes from the backend.
- iOS store build (code is iOS-compatible, but only Android is targeted and only web/JS checks run here).

## Architecture

| Concern | Choice | Why |
|---|---|---|
| App | Expo SDK 58, React Native 0.88, Expo Router, strict TypeScript | Required stack, prebuild-free Android target, iOS-compatible primitives only |
| API | Fastify 5 + TypeScript (Node 24) | Own backend, typed Zod contracts shared with the app, runs anywhere |
| DB | Supabase Postgres, private `findnearpg` schema | Fastify uses a verified TLS connection and runs the same SQL migrations in local integration tests |
| Auth | Email OTP + scrypt passwords, opaque bearer sessions (hashed at rest) in `expo-secure-store` | Email auth without a provider dependency; swap to Supabase Auth without schema changes |
| Storage | Local upload volume behind `/files`, `property-photos` bucket semantics | Private photo uploads validated server-side; Supabase Storage adapter is one function away |
| Access control | Row-level security on every table keyed on `app.user_id` / `app.role`, plus SECURITY DEFINER functions for transitions | Ownership enforced in the database, not in the client |

Data model (all `uuid` PKs, `timestamptz` timestamps): `app_users`, `auth_sessions`, `email_tokens` (OTP), `owner_profiles`, `owner_documents`, `properties`, `property_photos`, `room_types`, `shortlists`, `booking_requests`, `reviews`, `moderation_events`, `notifications`, `support_requests`, `plan_definitions`, `mail_outbox` (dev mailer only).

Allowed statuses
- `owner_profiles.verification_status`: `draft → pending → approved | rejected`; `rejected → pending`.
- `properties.status`: `draft → pending → approved | rejected`; `approved → archived`; `rejected → draft`.
- `booking_requests.status`: `requested → accepted | declined | cancelled`; `accepted → completed`.

Key APIs: `/auth/*`, `/search`, `/listings/:id`, `/listings/:id/reviews`, `/me/shortlist`, `/bookings`, `/owner/*`, `/admin/*`, `/me/notifications`, `/support`, `/plans`, `/health`.

The API reads `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, `AUTH_SECRET` and mail credentials from its environment. The app receives the API address through `EXPO_PUBLIC_API_URL`.

## Risks and assumptions

- The API needs the database password for the target Supabase project. See the README for connection and migration instructions. Fastify still manages authentication and file access.
- No Android SDK and `dl.google.com` is unreachable, so no APK/AAB and no device-lab run is possible here. Android build checks are reported as not run.
- The reference site `findnearpg-web.onrender.com` does not resolve from this workspace; the product shape comes from the request (search, owner entry, tenant signup) and its stated budget presets.
- Photo uploads are validated by MIME + size and served from a restricted local volume; a public bucket/CDN is a later infrastructure step.

## Phases

## Phase 1: Vertical slice — owner → moderation → tenant booking

Goal: one listing travels from owner submission through admin approval to guest discovery and a tenant booking request, on real tables, policies and API.

- [x] Monorepo scaffold (Expo app, Fastify API, shared contracts), env template, lockfile, setup scripts
- [x] Migrations: schema, allowed statuses, RLS policies, seed-safe helper functions
- [x] API: auth (OTP signup, password sign-in, recovery, sessions), search/listings, shortlist, bookings with capacity transaction, owner listing CRUD + moderation, admin decisions
- [x] Seed: Bengaluru demo inventory (approved + pending), two unrelated owners, tenant, admin, labeled demo
- [x] App: Home, Search, Listing Details, auth screens, Saved, My Bookings, Owner dashboard/create, Admin moderation
- [x] Integration tests for search, auth, cross-owner isolation, status transitions, duplicate/capacity booking rules

Verified 11 Dec 2026 on local Postgres + web build: API suite 17/17, mobile `tsc --noEmit` clean, and browser checks at 390px and 1280px covered guest search → listing → shortlist → sign-in → booking request, owner dashboard/create screen, admin queue, and the unavailable-room state. Owner accept/decline is covered by the API suite; the browser pass did not confirm an accept. Android build and device run remain blocked (no SDK, `dl.google.com` unreachable).

Acceptance: running the API + app, a guest finds an approved Bengaluru demo PG without signing in, a tenant saves it and sends a booking request, the owner sees and accepts it, and a second owner cannot read the first owner's draft listing.

## Phase 2: Owner depth and notifications

Goal: owners can run their portfolio from the phone.

- [x] Photo upload with validation and ordering, room-type editor with per-sharing prices
- [x] Availability updates inside server validation, archive flow, rejection reasons shown
- [x] In-app notifications for moderation decisions and booking events; unread badge
- [x] Reviews surfaced on listings and in owner dashboard

Acceptance: an owner uploads photos, sets three sharing prices, changes availability, archives a listing, and sees each notification with a working read state.

Verified 11 Dec 2026: photo ordering and partial-order rejection covered by the API suite; owner edit screen saved details through the UI at 390px; notification inbox listed booking events and mark-all-read cleared unread at 390px; desktop guest search to listing passed at 1280px. Not browser-verified: adding three sharing prices in one session, changing availability and archiving from the edit screen, and the Account tab unread badge.

## Phase 3: Tenant account hardening and support

Goal: every blocked path recovers.

- [x] Session expiry handling with re-auth and return to the original action
- [x] Password recovery end to end, OTP resend/expiry states, invalid-upload errors
- [x] FAQ, support request form, policy pages; review eligibility after completed visit

Acceptance: an expired session returns the tenant to the exact booking they started after sign-in, and a support request appears with a status an admin can close.

Verification: API suite 24/24 (expired session → 401 → re-sign-in → original shortlist succeeds; OTP resend 429 with retryAfterSeconds, old code superseded, expired code rejected with reason; anonymous support accepted, throttled to one per email per minute and attached to the account when signed in). Browser at 390px and 1280px: FAQ opens, policy pages load, signed-out support message posted and receipted, admin sees the request and closes it, no page errors, overflow or contrast findings. Sessions now sit in expo-secure-store on device, AsyncStorage only on the web export. Not browser-verified: the session-expired banner and the restored visit-request draft need an expired token mid-flow.

## Phase 4: Admin and release readiness

Goal: ship-ready moderation and Android release.

- [x] Admin stats, moderation history with actor and timestamp, owner document review
- [x] Subscription plan screen reading backend plan data; entitlement copy
- [x] Play release checklist, APK/AAB build pipeline documentation; staging deploy runbook
  (the staging deploy itself is not executed: no Supabase staging project or host access)

Acceptance: a rejection reason reaches the owner, the audit trail shows who decided what and when, and the release checklist is executable step by step.

Verified 11 Dec 2026 on local Postgres + the web build: API suite 25/25, lint clean, both
typechecks clean. Live API path checked end to end with curl: owner creates a listing, uploads a
photo and submits it → admin approves → the listing appears in guest search → a second owner gets
404 on the same listing (read and write). Admin screen at 390/768/1440 shows stats, the owner
verification queue, moderation queue, support queue and recent decisions with actor email and
timestamp; the owner plan screen renders `/api/plans` data with entitlement copy and a
payments-inactive note. `docs/RELEASE.md` was corrected to the real env names (`AUTH_SECRET`,
`APP_ENV`, `PUBLIC_API_URL`) and endpoints (`/api/health`, `/api/plans`). Open: staging deploy and
the signed APK/AAB need Supabase, host and Expo/Play access.
