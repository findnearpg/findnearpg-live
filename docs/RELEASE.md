# Release runbook — FindNearPG Android v1.0.0 (versionCode 1)

## 1. Environments

| Environment | API base URL | Database | Demo data |
|---|---|---|---|
| Local | `http://localhost:4000` (web preview proxies `/api`) | Local Postgres (`DATABASE_URL` in `.env`) | Seeded Bengaluru inventory (`apps/api/scripts/seed.ts`) |
| Staging | `https://staging-api.findnearpg.in` | Supabase Postgres (staging project) | Same seed script, clearly labeled demo rows |
| Production | `https://api.findnearpg.in` | Supabase Postgres (production project) | **Never seed.** |

Copy `.env.example` to `.env` and set per environment: `DATABASE_URL`, `AUTH_SECRET`
(pepper for session tokens and OTP hashes), `APP_ENV` (`local | staging | production`; gates
demo inventory and the dev mail outbox), `PUBLIC_API_URL`, `UPLOAD_DIR`, `SMTP_URL` +
`MAIL_FROM` (OTP and recovery mail, required in production) and `CORS_ORIGINS`.

Admin access is not self-service. Provision it once per environment by setting the operator's
row: `update app_users set role = 'admin' where email = '<operator email>';`

### Staging deploy (API + DB)

1. Create a Supabase staging project; copy its connection string into the API host's
   `DATABASE_URL`.
2. Apply migrations and reference data in order:
   `npm run db:migrate --workspace @findnearpg/api` (runs `apps/api/db/migrations/001…005`).
3. Seed demo inventory: `npm run db:seed --workspace @findnearpg/api`
   (Bengaluru fixtures, labeled demo rows; refuses to run when the API env is production).
4. Deploy the Fastify API (`apps/api`) to the staging host with the staging env file
   (`APP_ENV=staging`); `GET /api/health` and `GET /api/plans` should return 200.
5. Smoke test on the staging build: sign in as demo tenant and owner, submit a listing, approve
   it as admin, confirm it appears in guest search.

## 2. Android build pipeline

Requires an Expo account and EAS CLI (`npm i -g eas-cli`), run from `apps/mobile/`.

- Internal test APK (arm64, physical device, Metro stopped):
  `eas build --platform android --profile preview` → download the APK, sideload it, verify
  guest search, sign-in, booking, owner and admin flows against the staging API.
- Play Store AAB (needs Play signing access accepted in the Play Console first):
  `eas build --platform android --profile production` → produces a signed `.aab`.
- Store submission (needs `play-service-account.json` from the Play Console API access page):
  `eas submit --platform android --latest`.

Package name `in.findnearpg.app`, version and `versionCode` are managed in `apps/mobile/app.json`
(`autoIncrement` raises `versionCode` on each production build).

## 3. Play release checklist

- [ ] Listing assets: app name, 512×512 icon, feature graphic, 2–8 phone screenshots.
- [ ] Privacy policy URL points at the live privacy page (in-app: `/legal/privacy`).
- [ ] Data safety form: email address (account), no data sold; photos only when the owner uploads.
- [ ] Content rating questionnaire completed (everyone; no user-generated chat in this release).
- [ ] Target audience: 18+ (rental contracts).
- [ ] Support email published (in-app support form routes to the same inbox).
- [ ] Internal testing track: APK from the `preview` profile verified on a physical arm64 device
      with Metro stopped; record device model, Android version, commit SHA and app version.
- [ ] Production release: AAB from the `production` profile, staged rollout 10% → 50% → 100%.

## 4. Known limits of this release

- Online payments and automated subscription activation are off; the owner plan screen is
  informational and served from `GET /plans` (`is_purchasable = false`).
- Live chat is out of scope; support runs through the in-app form.
- Uploads are stored on the API host's restricted volume; move to Supabase Storage with
  signed, non-public read URLs before scaling beyond one API instance.
