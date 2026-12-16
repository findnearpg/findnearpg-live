# FindNearPG web and mobile checks

15 December 2026 · Local Windows workstation · Android 14 emulator · Edge

The owner and renter experiences share the FindNearPG mark and palette. Each website has a separate session. The installed owner and renter apps have separate identities, navigation and secure session storage. Admin access stays on the admin website.

## Local deliverables

- [Renter app comparison](../var/qa/FindNearPG-renter-preview.html) shows both Android layouts with seeded demo listings. See [renter layout and interaction checks](#renter-layout-and-interaction-checks).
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

## Renter layout and interaction checks

The following checks cover separate local builds from 15 December. The Android development build used the local API on port 4000 with `adb reverse tcp:4000 tcp:4000`. See [Android setup](MOBILE_APPS.md#local-android-test) before installing it.

On the 720 × 1560 Android emulator, the first room photo moved from about pixel 1,302 to pixel 532. Home displayed the first listing and two budget shortcuts. Search displayed three complete results instead of one. These measurements depend on the screen, font size and test listings.

| Files under `apps/mobile` | Changes checked |
| --- | --- |
| `app/(tabs)/_layout.tsx`, `src/ui.tsx` | One header per tab, notifications, selection indicators, smaller insets, pull-to-refresh and keyboard dismissal |
| `app/(tabs)/index.tsx`, `app/(tabs)/search.tsx`, `src/renter/Discovery.tsx`, `src/search-state.tsx` | Locality and budget shortcuts, draft filters, cancellation on navigation or filter changes, duplicate tap prevention and retry with previous results visible |
| `src/ListingCard.tsx`, `app/listing/[id].tsx`, `src/renter/PhotoPager.tsx` | Swipeable cards, responsive results, photo counter, previous photo and image retry controls |
| `app/(tabs)/saved.tsx`, `app/(tabs)/bookings.tsx`, `src/renter/GuestPrompt.tsx` | Guest browsing, saved rooms, booking dates and status filters |
| `app/(tabs)/account.tsx`, `app/auth/{sign-in,sign-up,verify,recover}.tsx`, `src/hooks.ts` | Account menu, shared branding and a resend countdown that accounts for time in the background |
| `src/owner/OwnerNavigation.tsx`, `app/owner/index.tsx` | Home tab, selection indicator, pull-to-refresh and account and section checks before displaying cached results |

### Renter build

- TypeScript, lint, web export, two portal metadata tests and 115 local API tests passed. Edge opened all three sign-in or entry pages at 390 px without console errors or failed requests. The first 17 browser tests passed before interruption. The responsive test passed separately at 320, 390, 768, 932 and 1,440 px.
- Android 14 checks covered the standard and 320 dp layouts, swiping listings and photos, the ₹10,000 rent filter, the ₹5,000 empty state, clearing filters and returning to Saved after sign-in. Both Saved links worked. Active and History separated confirmed and completed visits. Updating the app restored the session, and signing out restored guest browsing. The final emulator logs showed no app crash or unresponsive app.
- The local APK matched the installed digest, and the package, scheme, development signature and API address were checked. All 17 changed source files matched the Android source map. The APK SHA-256 was `01EC71E6F38BA0834BA306476898969F6B27406CE1CF3FBC174763019BE45FEA`. A checksum-verified copy of the preceding APK was retained during the update. Gradle reported deprecations ahead of Gradle 10.
- The iOS Hermes export passed. All nine preview sections and the image enlargement controls worked in Edge at 360 and 1,366 px.

### Interaction audit

The interaction audit passed mobile TypeScript, lint and four portal and download tests. The isolated Chrome harness in `var/qa/mobile-audit-search.cjs` passed 11 checks with simulated responses. Both app variants exported Android and iOS Hermes bundles using a loopback API. Metro reported conflicting `NO_COLOR` and `FORCE_COLOR` settings.

The audit left physical screen reader, text scaling, photo retry and gallery navigation checks open on Android and iOS. It also called for testing owner account changes, visits, slow refreshes, saved listings, authentication, background resend, web search and the owner dashboard against a disposable seeded API.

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
