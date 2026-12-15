# FindNearPG Cloudflare bootstrap · 15 December 2026

This records the `v1.0.0` Workers bootstrap deployed directly with the Cloudflare `cf` CLI. It is a hosted preview on Cloudflare-provided HTTPS addresses; the custom `www.findnearPG.com` and `api.findnearPG.com` hostnames have not been connected.

## Deployed Workers

| Role | Worker | HTTPS address | Version ID |
| --- | --- | --- | --- |
| API | `findnearpg-api` | `https://findnearpg-api.rajesh-tv-163ff7a3.workers.dev` | `19e0d9cb-d638-4d9c-8ac5-9d96ca37f555` |
| Renter | `www` | `https://www.rajesh-tv-163ff7a3.workers.dev` | `c6990d9a-8d1f-41f1-8903-94e84e019417` |
| Owner | `owner` | `https://owner.rajesh-tv-163ff7a3.workers.dev` | `0b423c0d-6812-4e13-b317-ea6d5a692944` |
| Admin | `admin` | `https://admin.rajesh-tv-163ff7a3.workers.dev` | `16e78c2f-8b20-4336-9694-230987d9e106` |

The three site Worker versions carry the Cloudflare version tag `v1.0.0`. The API was initially deployed with that tag, then Cloudflare created the active API version above when `AUTH_SECRET` was added. This is not a GitHub tag or a GitHub-triggered deployment.

The three site Workers serve the renter, owner and admin exports through Workers Static Assets. Each uses a service binding to `findnearpg-api` for same-origin `/api` requests. All preview pages and assets send `X-Robots-Tag: noindex, nofollow`; the renter page has no canonical URL and `robots.txt` disallows crawling. The renter Worker redirects owner-only paths to its root.

The private R2 upload bucket `findnearpg-prod-uploads` is bound to the API. Cloudflare Images is also configured as an API binding. No object was uploaded and no image workflow was verified.

## Live checks

- The renter root and `/search`, owner root and admin root returned HTTP 200 over HTTPS.
- A renter JavaScript bundle returned HTTP 200.
- The renter `robots.txt` returned `Disallow: /`; renter HTML had no canonical link.
- The renter `/owner` route returned HTTP 302 to `/`.
- `GET /api/health`, both through the renter service binding and on the direct API URL, returned HTTP 503 with `service_unavailable`, `Cache-Control: no-store` and `Retry-After: 60`.
- Cloudflare deploy dry-runs completed for the API and all site modes. Site Worker tests passed 5/5, API Worker test passed 1/1, portal/download tests passed 5/5, workspace typecheck passed and npm audit reported zero vulnerabilities after the build-tool update.

## Backend activation requirements

The API remains unavailable because its Worker bindings are not configured. Two Hyperdrive configurations now exist: admin ID `334ad47986034088ab27df261ee2d340` and runtime ID `f43b436ea8e949afa9e42606f3363396`. Query caching is disabled on both. Cloudflare reports both origin usernames as `postgres`; the runtime configuration must be updated to the separate restricted login used by `APP_DATABASE_URL`, a member only of `findnearpg_runtime`, which is itself a member of `findnearpg_api`. The startup security gate rejects the shared privileged login. Do not upload database URLs as Worker secrets; Hyperdrive stores the origin credentials. After the runtime login is corrected, set these non-secret IDs as `FINDNEARPG_ADMIN_HYPERDRIVE_ID` and `FINDNEARPG_RUNTIME_HYPERDRIVE_ID` in the Workers Builds environment and bind them through `apps/edge/cloudflare.config.ts`.

Cloudflare currently lists `AUTH_SECRET`, `EMAIL_USER`, and `EMAIL_PASSWORD` as Worker secrets. The local Worker source accepts those Google credentials, uses `smtp.gmail.com` with STARTTLS on port 587, and defaults `MAIL_FROM` to the authenticated account. Google accounts with 2-Step Verification may require an App Password. The email-source change is not deployed yet. The latest live API health check returned HTTP 503 with `Cache-Control: no-store`.

No database was connected, inspected, migrated, seeded or modified in this deployment. No API authentication, SMTP delivery, file upload, mobile client, production data, accessibility journey or custom-domain certificate was verified.

## GitHub deployment status

The deployed Workers were uploaded directly from this local working tree. Cloudflare Workers Builds is not connected to GitHub yet. No Git commit, push, GitHub release, or `v1.0.0` Git tag was created. The complete working tree still needs review before its source is published to the GitHub production branch.

The persistent Workers Builds credential has since been created as `FindNearPG GitHub Builds v1.0.0` (Build token UUID `ad9462b0-940d-4fe3-8f29-74afa3c90cb8`). Its associated user-owned API token is limited to Workers CI Write and Workers Scripts Read for this Cloudflare account. The secret values are not recorded here. No API build records exist yet; the last repository connection attempt failed because the GitHub integration was not linked. Complete Cloudflare Workers & Pages GitHub authorization and restrict the app to the FindNearPG repository before configuring builds.

The local tree still contains 127 modified or untracked paths, including substantial API, mobile, shared-package, release-evidence and Cloudflare changes. No broad commit or push has been made. Review and select the exact v1.0.0 source before publishing it.

After the GitHub connection and source review, configure Workers Builds for the API and each site mode. Before custom domains are attached, update `WEB_DOMAIN`, `CORS_ORIGINS`, the site Worker configuration and mobile `EXPO_PUBLIC_API_URL` values to the approved `www.findnearPG.com` and `api.findnearPG.com` origins. Only then should indexing be enabled.

## Readiness

This bootstrap does not change the `NOT READY FOR PRODUCTION` decision in [the release decision](../FINAL_RELEASE_DECISION.md). Credential revocation evidence, signed owner approvals, an authorized staging rehearsal, actual database and SMTP verification, signed mobile builds, device checks and production operations approval remain outstanding.
