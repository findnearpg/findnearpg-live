# FindNearPG web and mobile checks

15 December 2026 · Local Windows workstation · Android 14 emulator · Edge

The owner and renter experiences share the FindNearPG mark and palette. Each website has a separate session. The installed owner and renter apps have separate identities, navigation and secure session storage. Admin access stays on the admin website.

## Local deliverables

- [Renter app comparison](../var/qa/FindNearPG-renter-preview.html) shows the latest Android layout alongside the earlier one. See [the renter update](RENTER_MOBILE_UI.md) for the scope and checks.
- [Earlier portal screenshots](../var/qa/FindNearPG-preview.html) include the original renter screens, the owner app and 13 owner website sections at desktop and phone widths. They use local demo accounts.
- [FindNearPG Owner](../var/qa/apps/FindNearPG-owner-local.apk) and [FindNearPG](../var/qa/apps/FindNearPG-renter-local.apk) contain the application JavaScript. Neither requires Expo Go. See the [installation instructions](MOBILE_APPS.md). The files and checksum sidecars are in the ignored local QA directory.
- The app IDs are `in.findnearpg.owner` and `in.findnearpg.app`. Both APKs contain arm64-v8a and x86_64 libraries. They use a development signature and the local API through USB port forwarding. Do not publish these files.
- [Renter browser](http://localhost:3000/), [Owner browser](http://owner.localhost:3000/) and [Admin browser](http://admin.localhost:3000/) use the local Fastify service and an isolated PostgreSQL preview. The temporary browser test server and emulator were stopped after testing.

## Verification

| Check | Observed result |
| --- | --- |
| TypeScript, ESLint, Git whitespace | Passed across the workspaces and applicable scripts and tests |
| API, integration, configuration and request tests | 115 passed in 10 Vitest files on the local test database |
| Public page tests | 2 passed under the Node test runner |
| Edge browser tests | 18 passed, including registration, recovery, isolation, listing uploads, moderation, support, booking and review workflows. Seven affected checks passed again after the final layout and font fixes |
| Web export and local production-mode web process | Passed. Six public sitemap entries, canonical URLs without queries, noindex for private routes, valid cross-portal redirects, 404 for unknown pages, generic 502 on API outage |
| Local browser smoke | No failed requests or console errors on the three entry pages. A separate test deliberately interrupted search and verified recovery against the API |
| Dependency audit | npm reported zero known vulnerabilities in this run. This does not establish overall security |
| Android | Both builds passed, with package, link scheme, signing certificate, embedded bundle, selected permission and SHA-256 checks |
| iOS | Both Hermes exports and config introspections passed. Only the owner variant had a photo-library usage description. No signed IPA or TestFlight installation was produced |

### Android device run

An initial emulator run reported input timeouts in Owner and several Android services while native compilation was active. On a second boot after compilation, both apps installed together and accepted separate local demo logins. Owner restored the dashboard after a cold start. Signing out of Owner left the renter signed in after a cold start. Both apps redirected links targeting the wrong role. No FindNearPG app-not-responding events were recorded during the second run. Both demo accounts were signed out.

Owner screens checked included listings, room prices, deposits, availability, visit requests, inbox and account. Renter screens checked included search, saved PGs, bookings and account. These emulator checks do not cover physical device performance, native TalkBack or VoiceOver.

### Loading and rendering

In the 390 px local Edge sample the owner sign-in logo moved about 706 px when the form arrived. The corrected layout reserves a stable position. The browser reported no layout shifts on the repeat owner sign-in sample at 390 or 1366 px. The final 390 px entry measurements were as follows.

| Entry | Largest contentful paint | Observed layout shift sum |
| --- | ---: | ---: |
| Renter home | 2,368 ms | 0.031 |
| Owner sign-in | 1,612 ms | 0 |
| Admin sign-in | 1,272 ms | 0 |

These are individual local measurements. Field percentiles and Interaction to Next Paint were not measured. The [sample](../var/qa/apps/browser-smoke.json) is available locally.

## Changed files in the resumed work

| Purpose | Files |
| --- | --- |
| Project guidance and verification | `AGENTS.md`, `README.md`, `docs/WEB_PORTALS.md`, `docs/PORTAL_AND_APP_CHECKS.md`, `package.json` |
| Web metadata, HTTP responses, branding and preload | `scripts/portal-pages.mjs`, `scripts/serve-web.mjs`, `scripts/web-meta.mjs`, `packages/shared/src/web-portals.mjs`, `packages/shared/src/web-portals.d.mts`, `apps/mobile/src/PortalGuard.tsx`, `apps/mobile/src/owner/owner.css` |
| Request deadlines and skeletons | `apps/mobile/src/request.ts`, `apps/mobile/src/api.ts`, `apps/mobile/src/ui.tsx` |
| Loading state consumers under `apps/mobile/app/` | `(tabs)/bookings.tsx`, `(tabs)/saved.tsx`, `notifications.tsx`, `admin/index.tsx`, `owner/index.tsx`, `owner/plan.tsx`, `owner/verification.tsx`, `owner/listing/[id].tsx` |
| Regression tests | `apps/api/test/mobile-request.test.ts`, `scripts/portal-pages.test.mjs`, `e2e/product.spec.ts` |

The repository already contained portal, app, database and release work. Its earlier changes and historical release evidence were preserved. The new disposable QA database needed its default public TEMP grant removed before the existing startup checks would allow the local service to run. No production data or schema was changed.

## Remaining checks

- The Android build reported Gradle and dependency deprecations and a JVM metaspace warning during the owner build. The build completed. Review toolchain compatibility before upgrading Gradle. The browser runner also reported a terminal colour environment warning.
- Push remains off in the local apps. Real delivery, device permissions and delivery receipts require separate verification. See [mobile setup and release requirements](MOBILE_APPS.md).
- Release signing, iOS device and physical Android testing, accessibility sign-off, store submission and hosted deployment remain outstanding. No commit, push, store upload or hosted deployment was performed. This record does not replace the existing release decision.
- Restore the previous matching server and web export together if rolling back. Mobile changes require rebuilding the respective app. The isolated Android build cache and emulator are retained under `D:\fnpg-build-1214` for incremental work.
