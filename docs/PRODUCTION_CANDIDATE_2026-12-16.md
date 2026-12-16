# FindNearPG production candidate · 16 December 2026

**NO-GO for public launch and native publication.** The hosted preview returned intermittent 503s, slow health responses and no inventory. Local acceptance cannot establish availability, mail delivery, production authorization or device acceptance. Keep public rollout on hold.

## Scope and provenance

This review continues work on `Rajesh3655/build-findnearpg-from-scratch` at `2efe32ec4d128196d450f0e49a4cdb8a9ac97842`. The attached production prompt uses the checklist 01–18 below. [AUDIT.md](AUDIT.md) has a separate older F-series register. The original referenced PDF and fix checklist were unavailable. No push, commit, deployment, DNS change, live record mutation or secret rotation was performed.

Earlier read-only Cloudflare deployment metadata for `www` identified version `095597a9-9f5d-49a0-8684-383e61771dca` with an annotation referencing that revision. This does not prove byte equality. The working tree contains prior work and concurrent Home and LocationPicker edits, all preserved. The path inventory covers the combined delta. All new QA evidence is under `var/qa/production-20261216/` and separate from signed release evidence. The previous report is preserved there as `report-before-continuation.md`.

## Hosted verification

| Read-only check | Evidence | Release implication |
| --- | --- | --- |
| Earlier preview | Earlier 200 health and zero inventory observations were followed by timeouts with a five-second client limit. | Single successful requests cannot close the availability gate. |
| Bounded reads, 16 December | `rc-hosted.log` shows 503 for health in 892 ms and Bengaluru in 665 ms. Whitefield and all cities responded 200 with zero total in 8,200 and 9,294 ms. | Investigate availability and latency before accepting any workflow. |
| Worker telemetry | `hosted-stages.log` contains aggregate counts from a one-hour Cloudflare CLI query. Two events were in database checks and one in maintenance. Repeated grouped and time-bucket counts refer to the same events. | No underlying exception or definitive causal link was established. Check cold concurrent requests, request cancellation, connection capacity, Hyperdrive logins and the actual database verification findings in approved staging. |
| Later sequential reads | `preview-recheck.log` shows health 200 in 8,093 ms, Bengaluru 200 in 1,739 ms and all cities 200 in 1,642 ms. Both searches returned zero. Home had header and HTML noindex, robots disallowed all and sitemap returned 404. | No production change was made. Hosted availability remains unverified. |
| Hosted transactions | No approved hosted test accounts, genuine available property, paired restore target or controlled receiving inbox were supplied for this release. | No hosted visit, moderation write, SMTP recovery, restore or load test was attempted. |

## Implementation and safety boundaries

- The Worker serves useful HTML before JavaScript for discovery, search, public listing facts, policies, account deletion and support. Anonymous search reuses one validated page only for its matching query. Active filters, history and saved device searches survive navigation. Literal percent and underscore searches no longer act as wildcards. Grids use stable ordering.
- Public listing metadata uses an allowlist, HTML escaping, canonical URLs, Open Graph, location links and breadcrumb structured data. Live availability, rent, sharing and amenities come from the API. Private moderation notes are withheld from public search and non-privileged listing detail. The SSR subrequest sends no user cookies or authorization tokens. Cancellation, timeouts, strict path validation, 404 and no-store 503 paths are covered.
- The first search page has a 3.5 s server lookup budget. Slow hosted responses can exceed it. The normal client handles recoverable failures. Measure this deadline against approved staging traces. Anonymous SSR has no authority to reveal a private listing.
- Renter rescheduling requires fresh terms and owner confirmation. Cancellation and the replacement request run under the tenant identity in one database transaction. A reserved bed is released on success. Invalid dates, ownership failures, changed rents and conflicting operations cannot partially replace the original. Tests exercise simultaneous attempts, rollback and unauthorized access. No schema migration was required.
- The JPEG metadata remover preserves baseline and progressive image scans. Node and Cloudflare implementations support bounded sizes and WebP/JPEG outputs. The API checks file visibility before storage access. Authenticated photo responses use private no-store and anonymous public photos retain the five-minute cache policy. Changes to visibility can take up to that public cache lifetime to reach existing clients. No private document cache was added.
- The Worker caches a completed startup verification within its isolate. In-flight verification stays with its own request and failures reject that request. Concurrent cold requests can perform more than one verification. Three transaction-local catalog settings use one round trip per login, retaining the statement and lock limits and catalog-only search path. No database gate or demo-data check was removed.
- The export defers web scripts, preloads two WOFF2 fonts, lazy-loads portal frames and provides three responsive skyline sizes. The Worker uses immutable caching only for fingerprinted JavaScript in the new delivery path. It negotiates precompressed copies and falls back to the original assets. Budget tests verify Brotli round trips, defer attributes, fonts and image sizes. Store links use the configured publication state.
- Verification now includes a dependency gate, isolated PostgreSQL, Worker builds, a paired restore, SSR with and without JavaScript and three browser engines. Pushes and pull requests only verify. Publishing requires a manual selection on main, production environment controls and both Hyperdrive IDs. API and site smoke checks reject missing real inventory, private notes and lost preview exclusions. These occur after the relevant deployment steps. A failing smoke test can leave a partial rollout.

## Defensive security and recovery

The controls were reviewed against authorization, session, input, resource and upload risks in the OWASP Top 10, API Top 10 and ASVS. This is a scoped engineering review. It cannot certify the application or rule out unknown vulnerabilities. The review used [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). Worker behavior was checked against Cloudflare guidance on [request isolation](https://developers.cloudflare.com/workers/observability/errors/), [precompressed bodies](https://developers.cloudflare.com/workers/runtime-apis/response/) and [image transformations](https://developers.cloudflare.com/images/optimization/binding/).

| Control | Evidence and limitations |
| --- | --- |
| Authorization | Local API tests exercised role checks, tenant/owner separation, restricted login, moderation, protected uploads, unauthorized status changes and session expiry. The database verifier separately checks runtime privileges, role chains, policies and privileged routines. |
| Sessions and input | The REST path retains HTTP-only browser cookies, explicit browser requests, origin controls, rate limits, bounded I/O and native session handling. Recovery tests used a local mail sink. Parameterized SQL, strict date/terms validation, encoded rendering and allowlisted file paths guard the changed data flows. Hosted cookie flags, TLS, provider throttling, mail, CORS and device storage still require target evidence. |
| Secrets and dependencies | The production export disables dotenv and filters server-only settings. No real secrets were provided to Worker tests. The missing-secret warning is expected for the fail-closed test. npm reported zero known advisories. Historical credential retirement remains unverified. Do not retrieve or try old credentials. |
| Manual local restore | A quiescent disposable PostgreSQL 15 dump of 131,111 bytes with SHA-256 `ecc59c6bc7c4f24ee30cea023cdcd5a50812b65437f4cbff067066fe23a4c8de` was restored to a separate database with copied uploads. Counts matched for 12 migrations, four fixture users, seven properties, four approvals, two requests and eight photo hashes totaling 1,622,409 bytes. Database-level TEMP privileges had to be restricted separately. |
| Automated paired rehearsal | `rc-restore.log` recorded 2,717 ms, SHA-256 `a935ea83afac77e657fd9af307659cc9b576c1942e51f70f882e33ce0e3f20e8`, 19 table fingerprints, eight verified file hashes and four visible approved properties under the anonymous role. It uses a fresh database on an explicitly disposable demo cluster. This timing does not establish a production recovery objective. |
| Independent reader | `gate-restored-verify.log` and `gate-restored-monitor.log` passed with zero findings on the restored profile of 19 tables, 35 policies, 29 routines, 21 definers and 10 triggers. Local loopback trust authentication does not exercise hosted TLS, password enforcement or production identity configuration. |

All task-owned QA listeners were stopped and ports 3318, 3329, 4328, 4329, 55617 and 55618 checked. The temporary API environment file was removed. Automatic approval review blocked recursive deletion of the unused p55617 local cluster directory outside the workspace. It remains stopped. The p55618 fixture and recovery evidence are retained locally.

## Verification

| Check | Outcome | Local evidence |
| --- | --- | --- |
| Unit and regression | 11/11 portal, release, store and measurement tests, 127/127 API and integration tests across 12 files | `release-portal-metrics.log`, `release-api.log` |
| Workers | 15/15 site tests and 4/4 API Worker tests, including cancellation, preview exclusion, image negotiation, metadata, sitemap pagination and concurrent database validation | `release-site.log`, `gate-edge-tests.log` |
| Quality | Lint and all workspace type checks passed. Dummy local Hyperdrive identifiers were used for type generation. No production credentials were required. | `complete-lint.log`, `release-types.log` |
| Dependency review | npm audit at the low severity threshold reported zero known vulnerabilities | `rc-audit.log` |
| Chromium | 34/34, 3.4 minutes | `e2e-rc-chromium.log` |
| Firefox | 34/34, 5.2 minutes | `e2e-rc-firefox.log` |
| WebKit | 34/34, 5.3 minutes | `e2e-rc-webkit.log` |
| Worker catalogue in Chromium | Phone 390 px and desktop 1280 px, with JavaScript both off and on. No overflow, no duplicate search request and one 640 or 960 px cover. Demo detail stays excluded, unknown listing returns 404. | `verified-catalogue.log` |
| Native bundles | Renter and owner each exported for iOS and Android in production mode using a non-routable HTTPS test origin. No signed binaries, hardware install, device-lab testing or live push delivery. | `rc-native-renter.log`, `rc-native-owner.log` |
| Builds | Web export and API/site Worker builds passed. Application JS hashes matched the browser-tested export. Standalone Worker checks exercise the current response headers and public HTML. | `verified-export.log`, `release-api-build.log`, `final-site-build.log`, `verified-budget.log` |

The browser suite used the multi-portal local server, an isolated seeded database and its own upload directory. Test data was reset between browser engines. The Worker catalogue checks and Lighthouse used a separate read-only HTTP adapter with the actual site request handler, production web files and restored local database. The adapter uses a synthetic eligible origin and does not alter public DNS. Earlier failed runs remain in the QA folder. The site tests caught incompatible redirect handling during SSR, which now uses manual redirect handling and rejects non-success responses. Lint caught two browser globals in the new smoke check and passed after correction. Firefox and WebKit emitted slow-file notices. Browser and Metro console color warnings are retained in their logs.

Local workflows cover sign-up, verification, recovery, wrong roles, independent sessions, logout failure, listing creation and editing, owner upload, administrator approval, search, URL history, location denial, shortlist, comparison, visit changes, owner response, completion, review, support and account deletion. The tests include Axe checks, keyboard navigation, text enlargement, responsive layouts from 320 to 1440 px and simulated errors. Engine tests cannot establish compatibility with every installed Safari, Chrome, Firefox, Android or iOS version. Physical screen readers, real zoom, offline device recovery, notification permission, deep links, token storage, update paths and production mail delivery remain unverified.

## Technical SEO and answer visibility

- The preview stays excluded by host checks, robots rules and headers, even if the indexing flag is set. Approved production hosts are separately gated. Filtered URLs, private roles, demos, empty search, unavailable content and missing pages remain excluded.
- Default search has a canonical page only when the server returns eligible results. Sitemap generation checks anonymous approved, non-archived, non-demo properties with rooms. The default search entry also requires inventory in the default city. Large inventories use a sitemap index and paginated listing maps. Demo-only and missing inventory tests check exclusions.
- Public summaries link to search, support, policies and account-deletion instructions. Home uses the same visible answers as its FAQ data. Public listing detail includes a breadcrumb and direct links to locality search. These are useful answers about comparisons, availability, payment, contact and saving. There is no evidence of a ranking, rich result or AI citation.
- The locality links currently lead to filtered, excluded searches. Independently verified locality pages require genuine inventory and reviewed facts on transport, rent ranges, sample sizes and dates. Publishing empty keyword pages would mislead users. Search Console, Bing and field data still require an approved domain and measured activity.

### Reproduction commands

Use Node 24 and the locked workspace dependencies. Configure the local-only database variables in the workflow on a disposable loopback cluster first. The integration suite resets `findnearpg_test`. Never reuse credentials or URLs from a shared environment.

1. Run `npm ci --no-fund` in a clean checkout. For local checks run `npm run lint`, `npm run typecheck`, `npm audit --audit-level=low` and `npm test`. The final component runs used `node --test scripts/portal-pages.test.mjs scripts/app-downloads.test.mjs scripts/metrics.test.mjs` and `npm --workspace @findnearpg/api run test` separately. Use the workflow's dummy identifiers and loopback settings for local Worker checks.
2. Run `npm run web:build`, `node scripts/check-web-budget.mjs` and `npm run build --workspace @findnearpg/cloudflare-site`. Run `npm run build --workspace @findnearpg/cloudflare-api` and both `npm run test --workspace @findnearpg/cloudflare-site -- --run` and `npm run test --workspace @findnearpg/cloudflare-api -- --run`.
3. Follow [the isolated browser job](../.github/workflows/cloudflare.yml) for the fresh `findnearpg_browser` database, isolated uploads and matching ports. Run `node scripts/rehearse-restore.mjs` after seeding and before concurrent use. Run `npm run dev` and `npm run test:e2e -- --reporter=list` with `E2E_DISPOSABLE=1`, the matching `E2E_PORT` and each `PW_BROWSER` in turn. Reset only the disposable demo fixtures between runs.
4. Start the restored local fixture API on 4328. Run `node scripts/serve-release-qa.mjs apps/mobile/dist 3318 http://127.0.0.1:4328` and `node scripts/check-public-catalogue.mjs 3318` with the disposable flag. Use `node scripts/lighthouse-audit.mjs <manifest> <new-output-directory>` with the QA files `lighthouse-rc-manifest.json` and `public-info-manifest.json`, Chrome installed and a fresh output folder per manifest. Keep results separate from reviewed evidence.
5. For each native variant configure the matching production profile and a non-production HTTPS test origin for bundle QA. Use `npm --workspace @findnearpg/mobile exec -- expo export --platform android --platform ios --max-workers 2 --output-dir <fresh-directory>`. Never distribute these QA exports.
6. Check `git diff --check` and review newly added files explicitly. The local workflow YAML was parsed. A remote GitHub Actions run and a clean runner installation are independent gates.

### Offline measurement and consent boundary

`npm run --silent metrics:summary` reads an approved JSON Lines export on standard input. It does not contact a provider. In PowerShell use `Get-Content -LiteralPath $approvedExport | npm run --silent metrics:summary`. Each row requires `consent` set to true, `device` set to mobile, tablet or desktop, a random lowercase UUID v4 `eventId` scoped to that action or navigation, and `event`. Reuse an ID only to redeliver the identical event. Exclude identities, locations, free text, URLs and tokens. Reject unknown fields and conflicting duplicates. Never infer consent from an ID.

- Terminal events are `search`, `listing_open`, `save`, `visit_request` and `owner_reply`. Use `outcome` of success or failure, or empty for a successful search with zero results. Do not count network retries as new actions.
- A finalized `vitals` event supplies one or more numeric `lcpMs`, `cls` and `inpMs` values. Omit unobserved measurements. The output includes per-device sample sizes and nearest-rank p75. No interactions yields null INP.
- Use at most 50,000 rows and 16 million characters per input. Calculate each reporting population together. Combining precomputed percentiles across batches would be incorrect.
- Unit and CLI tests used synthetic events. They verified duplicate suppression, separate failure and empty counts, missing interactions and rejection without logging the input. Live collection, retention, deletion and reporting access require an approved implementation and consent flow. No visitor events or field percentiles were obtained.

## Mobile and desktop performance

Three cold Lighthouse 13.8.0 runs per device and route were taken against the local production export with standard Lighthouse mobile and desktop throttling. Scores and metrics are independent medians. LCP, TBT and Lighthouse modeled TTFB are in milliseconds. CLS is unitless. INP requires field interaction data and remains unknown. Device targets are LCP ≤ 2,500 ms, CLS ≤ 0.1, TBT below 200 ms, TTFB below 800 ms and field INP ≤ 200 ms.

The comparison uses the preceding 16 December candidate in `lighthouse-candidate` and `lighthouse-eligible-search`. Earlier supplied audit scores and hosted runs used different builds and conditions. The frozen original checkout measured Home 51/87, filtered Koramangala 50/96, filtered Indiranagar 47/88 and demo detail 49/74 on mobile/desktop. No equivalent frozen unfiltered search result was recorded. The first optimization pass is preserved in `lighthouse-rc`. Full final reports and traces are in `lighthouse-final` and `lighthouse-public-info`. Open [mobile](../var/qa/production-20261216/mobile.html) or [desktop](../var/qa/production-20261216/desktop.html) for ranges and per-run links. The report checksums and raw traces are local QA artifacts.

| Page | Device | Performance prior → current | Accessibility | Best practices | SEO | LCP | CLS | TBT | TTFB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | mobile | 74 → 78 | 100 | 100 | 100 | 2414 | 0.023 | 779 | 457 |
| Search | mobile | 53 → 66 | 100 | 100 | 66 | 3599 | 0.000 | 1193 | 460 |
| Koramangala | mobile | 57 → 68 | 100 | 100 | 66 | 3327 | 0.000 | 1149 | 457 |
| Indiranagar | mobile | 64 → 68 | 100 | 100 | 66 | 3354 | 0.000 | 1137 | 456 |
| Listing detail | mobile | 50 → 69 | 100 | 100 | 66 | 3417 | 0.000 | 1023 | 457 |
| Support | mobile | — → 76 | 100 | 100 | 100 | 790 | 0.000 | 1166 | 455 |
| Terms of use | mobile | — → 53 | 100 | 100 | 100 | 5630 | 0.000 | 1435 | 458 |
| Privacy | mobile | — → 57 | 100 | 100 | 100 | 5480 | 0.000 | 1060 | 456 |
| Account deletion | mobile | — → 59 | 100 | 100 | 100 | 5264 | 0.050 | 875 | 454 |
| Home | desktop | 99 → 99 | 100 | 100 | 100 | 770 | 0.000 | 42 | 127 |
| Search | desktop | 97 → 97 | 100 | 100 | 66 | 772 | 0.001 | 126 | 126 |
| Koramangala | desktop | 98 → 98 | 100 | 100 | 66 | 774 | 0.001 | 108 | 128 |
| Indiranagar | desktop | 98 → 98 | 100 | 100 | 66 | 778 | 0.001 | 105 | 126 |
| Listing detail | desktop | 74 → 97 | 100 | 100 | 66 | 748 | 0.000 | 142 | 126 |
| Support | desktop | — → 99 | 100 | 100 | 100 | 214 | 0.000 | 92 | 125 |
| Terms of use | desktop | — → 97 | 100 | 100 | 100 | 1074 | 0.000 | 94 | 125 |
| Privacy | desktop | — → 97 | 100 | 100 | 100 | 1103 | 0.000 | 109 | 125 |
| Account deletion | desktop | — → 97 | 100 | 100 | 100 | 1088 | 0.001 | 112 | 126 |

### Measured limits

The asset budget check recorded 366,761 compressed JavaScript bytes, down from 396,223 before the final compression pass. The two preloaded font files total 88,124 bytes. The 640, 960 and 1320 px skyline images are 51,218, 103,410 and 207,748 bytes. On the second mobile detail run the main photo transferred 47,045 bytes and two thumbnails transferred 2,816 and 3,150 bytes. Earlier original photos were approximately 219–267 KiB each. The second unfiltered search run transferred four covers of 16,887–29,159 bytes with no extra initial browser search.

Layout stability and the mobile CPU budget are distinct. Listing detail median CLS improved from 0.256 mobile and 0.870 desktop to 0 on both. Mobile detail LCP improved from 5,014 to 3,417 ms, but TBT rose from 486 to 1,023 ms. Mobile search LCP improved from 6,176 to 3,599 ms while TBT rose from 788 to 1,193 ms. The second mobile search report attributes about 2,117 ms of scripting to the Expo entry and estimates 96,409 entry bytes and 68,502 common bytes unused on that navigation. The longest tasks in that trace were about 579 and 356 ms. More compression alone cannot address the time spent executing code. The interactive app still mounts an Expo Router and React Native Web tree after first paint. Further reduction requires profiling the shared startup modules and splitting interactive initialization while preserving navigation, accessibility and authentication. No feature was disabled to raise a score.

Search and listing measurements used fixtures. Demo pages and filtered URLs intentionally have noindex. The prior unfiltered demo search scored SEO 100 under the earlier policy. It is now excluded to prevent empty or demo-only pages entering the index. The synthetic domain simulates approved routing for the remaining eligible pages. Scores do not attest to live indexing, traffic or field speed.

The mobile terms, privacy and account-deletion traces identify the later interactive policy paragraphs as the largest elements, even though the summaries render earlier. Their first mobile runs attribute about 1,094, 1,095 and 1,173 ms of scripting to the busiest bundle. A durable next change is to share the full policy sections with a progressively enhanced web renderer and measure the complete handover. The initial public summary must not replace policy access. For Home and Support the dominant remaining mobile limit is script blocking. Prioritize the shared entry dependencies and hydration cost. The desktop runs still have nonzero script and rendering costs. Retest every route against the same budgets and obtain explicit release-owner acceptance before shipping below 100.

No matched historical measurements exist for Support, Terms, Privacy and Account deletion. The additional four pages establish a current baseline. Reported performance uses every successful run for each final configuration, and the previous optimization pass is retained. The earlier search and listing SEO scores on demo or query pages should not be improved by weakening exclusions. Check real pages on the approved domain when true content is available.

## Audit checklist 01–18

| ID | Status | Evidence or remaining requirement |
| --- | --- | --- |
| 01 Credential retirement | Blocked | Pending dated provider revocation, independent rejection and access review. |
| 02 Hosted controls and recovery | Partial | Isolated paired recovery and reader checks pass. Hosted restore, protected identities, deletion replay, alerting and reversal remain open. |
| 03 HTTPS | Partial | Worker tests cover one-hop redirects on allowed hosts. Verify the approved domain, certificate chain, redirects and HTTPS coverage before enabling HSTS. |
| 04 Inventory | Blocked | Public search repeatedly returned zero. Local owner workflow and publication work with isolated fixtures only. |
| 05 Visit flow | Partial | Request, acceptance, rescheduling, cancellation, completion, review and recipient state tested locally. Hosted control accounts, notifications, receipt and real delivery remain open. |
| 06 Empty and error states | Verified locally | Browser checks distinguish an unserved location, filter mismatch, offline failure and retry. Hosted 503s remain a separate incident. |
| 07 Search persistence | Verified locally | Shared and reloaded filters, saved searches, back/forward, private location handling and literal filters tested. |
| 08 Skyline | Verified locally | 640/960/1320 px WebP assets, responsive preload, aspect ratio and one image request covered. |
| 09 JavaScript and fonts | Partial | 366,761 initial Brotli JS bytes, two font preloads and split portal frames. Measured mobile CPU cost remains above target. |
| 10 Layout stability | Partial | All 18 lab medians are at most 0.050. Server HTML, reserved photo dimensions and the matched detail skeleton are in place. Validate field CLS on target devices. |
| 11 CSP | Verified locally | Worker and browser checks retained strict script policy. Shared validation runs without dynamic compilation. Validate deployed headers separately. |
| 12 Trust copy | Verified locally | Help, public FAQ, terms, visible verified-owner contact guidance and visit actions explain no payment, no guarantee and the need for confirmation. |
| 13 Technical SEO | Partial | Metadata, SSR, sitemap, crawler and query tests pass. Verify genuine listings and content on the approved public hostname. |
| 14 Analytics | Partial | Offline validation, per-action deduplication and p75 calculation pass. Obtain privacy review, field sample plan, consent and retention decisions before collecting audience data. |
| 15 Locality content | Partial | Anonymous locality search returns actual property facts when available. Verified editorial sources and genuine local inventory are missing. |
| 16 App promotion and owner onboarding | Partial | Owner signup, store state and bundle exports tested. Release builds, devices, store URLs and publisher acceptance remain. |
| 17 Accessibility | Partial | Keyboard, role labels, reduced motion, responsive layouts and automated checks covered. Manual assistive technology, zoom, native and target-domain acceptance remain. |
| 18 Release checks | Partial | Local suites and guarded CI configuration verified at source level. Remote CI, reviewer enforcement, on-call and authorized rollback rehearsal remain open. |

## External requirements and accountable owners

Provide credentials only through the appropriate protected environment or secret manager. Keep secret values out of chat, evidence, source and Expo public variables.

1. **Security administrator** — Supply the historical revocation/rotation record, independent rejection evidence, access-log and affected-copy review under [credential remediation](CREDENTIAL_REMEDIATION.md). Complete an independent review of outstanding high and critical findings. An npm audit alone cannot close this gate.
2. **Infrastructure owner and DBA** — Identify the authorized isolated target, time window, permitted operations and recovery objectives. Supply protected runtime, service and reader configurations, approved CA, private schema, effective roles, separate cache-disabled Hyperdrive bindings and a synchronized sanitized database/R2 checkpoint. Include deletion replay and reversal authority. Verify the database check and maintenance errors, repeated cold and warm availability, rate limits, storage operations and regional latency under approved load. Require matching restore digests, reliable alerts and demonstrated escalation.
3. **Marketplace operations** — Onboard genuine owner-authorized PGs through the existing verified owner flow. Confirm owner contact consent, location, room type, rent, deposit, amenities, bed count, photos and usage rights. Moderate and publish only the approved records. Supply reviewed locality sources, dates and sample rules. Test discovery in served cities and genuine empty states elsewhere.
4. **QA and mail operator** — Provide controlled renter, owner and administrator accounts, an approved property, controlled recipient inboxes, a verified sender and appropriate provider permissions. Verify signup, expiry, resend, recovery, delivery and bounce handling. Reconcile the visit date, rent, receipt, owner decision, rescheduling, cancellation, notification, review and moderation across roles. Do not use customer accounts.
5. **Web, product and privacy owners** — Approve the custom domain, certificates, support contacts, indexing scope, search engine ownership and content. Require field metrics by device, consent and retention decisions and release-owner acceptance for each remaining performance gap. No visitor analytics was introduced. No conversion lift can be inferred from the local tests.
6. **Mobile release and accessibility QA** — Configure approved EAS projects, native IDs, Android signing and Google services where enabled, Apple team, signing profiles and push credentials, HTTPS API origin, controlled store listings and test devices or an authorized lab. Require installation, upgrade, recovery, camera and location permissions, deep links, notifications, session retention, offline behavior, VoiceOver and TalkBack results for each supported variant.
7. **Release approver and on-call owner** — Bind the reviewed source revision, build hashes, provider version records and sign-offs. Confirm GitHub branch and production environment reviewers, escalation contacts and the previous known-good deployment for every role. Keep explicit authorization separate from engineering verification.

## Configuration, rollout, monitoring and rollback

Keep `INDEXING_ENABLED=false` for workers.dev, staging and all private portals. The checked-in site configuration targets the preview domain. A custom-domain release requires reviewed routes, matching `WEB_DOMAIN`, role-specific `SITE_ROLE`, `ASSETS` and API bindings, exact allowlisted origins, `PUBLIC_API_URL` and certificate coverage. Only enable the authorized production renter hostname after eligible content and launch approval. Never change the preview exclusion.

Use `APP_ENV=production` for the production API, the reviewed `DATABASE_SCHEMA`, distinct admin and runtime database logins and the expected private search path. Keep the database gate and server-only `AUTH_SECRET`, `EMAIL_USER`, `EMAIL_PASSWORD` or configured SMTP transport, and authorized `MAIL_FROM`. Bind private `PHOTOS` storage and `IMAGES` transformations. Supply `SECURITY_DATABASE_URL`, `SECURITY_EXPECTED_HOST`, `SECURITY_EXPECTED_DATABASE`, `SECURITY_OWNER_ROLE`, `SECURITY_RUNTIME_ROLE` and `SECURITY_READER_ROLE` only to the independent verifier as appropriate. Configure GitHub protected values for the Cloudflare account, limited deployment token and sender. Configure the two Hyperdrive ID variables and approved public support details. For native releases use `EXPO_PUBLIC_APP_ENV=production`, the reviewed HTTPS `EXPO_PUBLIC_API_URL` without /api and the matching renter or owner profile. Disable local diagnostic paths.

1. Follow [release gates](RELEASE.md), [staging inventory](STAGING_INVENTORY.md) and [database controls](DATABASE_SECURITY_ENFORCEMENT.md). Run the adjudicated release revision through clean CI including the local-only disposable services. No new migration was introduced. A reviewed version and a verified recovery checkpoint are required before rollout.
2. Back up database and private files at a coordinated checkpoint. Record the schema, ledger, role grants, database-level privileges, encryption, file versions and SHA-256 manifest. Restore to a fresh isolated target. Compare counts and checksums, replay approved post-checkpoint writes and erasures, validate visibility, and run `npm run db:security:verify -- --json` and `npm run db:security:monitor -- --json` with the correct reader. Follow [recovery evidence](DATABASE_RECOVERY_EVIDENCE.md). Never reset shared data.
3. After explicit approval, use the guarded manual workflow on the reviewed main revision with required reviewers. Verify the API version, health, genuine search results and critical roles before releasing the tenant, owner and admin sites. Recheck browser sessions, protected assets, crawler behavior, provider mail and mobile compatibility. Do not publish mobile builds on the basis of a web release.
4. Monitor request failure rate, elevated route latency, startup database failures, maintenance errors, queue age, mail bounces, photo failures, rate limits, schema drift and field vitals. Use aggregate counts and correlation IDs without user content, query strings or credentials. Test alert receipt and escalation against the approved service and recovery objectives under the [operations checklist](PRODUCTION_OPERATIONS_CHECKLIST.md).
5. If a gate fails, stop rollout, record the deployed versions and use separately authorized provider controls to restore the previous compatible Worker versions and web export together. Recheck API, sessions, search, visits, storage, role boundaries, robots and monitoring. An application rollback needs no database downgrade for this candidate. Data recovery is a separate reviewed operation. Pause store rollout independently if the native signer or app fails verification.

## Complete changed-file record

Compared with the base commit, the working tree has 79 files in scope, including 47 modified paths and 32 new paths. The list includes the report itself, the existing Home and location-picker work and all other changes present at review. Generated QA output is excluded from version control. The 322 local artifact hashes are in `release-artifacts.sha256`. A pattern scan flagged the dynamic SMTP URL expression in the API Worker and its map. Review confirmed runtime interpolation. No literal credential was identified by that limited check.

### Deployment, package resolution and test configuration

- `.github/workflows/cloudflare.yml` · modified
- `README.md` · modified
- `package-lock.json` · modified
- `package.json` · modified
- `playwright.config.ts` · modified
- `docs/PRODUCTION_CANDIDATE_2026-12-16.md` · new

### Authorization, database checks, public listing queries, file handling and API regressions

- `apps/api/src/app.ts` · modified
- `apps/api/src/cloudflare-photo-services.ts` · modified
- `apps/api/src/node-photo-services.ts` · modified
- `apps/api/src/photo-services.ts` · modified
- `apps/api/src/routes/listings.ts` · modified
- `apps/api/src/routes/public.ts` · modified
- `apps/api/src/routes/tenant.ts` · modified
- `apps/api/src/security-catalog.ts` · modified
- `apps/api/test/api.test.ts` · modified
- `apps/api/test/cloudflare-photo-services.test.ts` · new
- `apps/api/test/search-filters.test.ts` · new

### API Worker isolation and startup regression tests

- `apps/edge/src/index.ts` · modified
- `apps/edge/test/index.test.ts` · modified
- `apps/edge/src/database-gate.ts` · new

### Public rendering, sitemap, asset negotiation and site Worker regressions

- `apps/site-edge/src/index.ts` · modified
- `apps/site-edge/test/index.test.ts` · modified
- `apps/site-edge/src/catalogue.ts` · new

### Portal screens, discovery, visits, sign-in guidance and web exports

- `apps/mobile/app/(tabs)/_layout.tsx` · modified
- `apps/mobile/app/(tabs)/account.tsx` · modified
- `apps/mobile/app/(tabs)/bookings.tsx` · modified
- `apps/mobile/app/(tabs)/index.tsx` · modified
- `apps/mobile/app/(tabs)/search.tsx` · modified
- `apps/mobile/app/_layout.tsx` · modified
- `apps/mobile/app/legal/terms.tsx` · modified
- `apps/mobile/app/listing/[id].tsx` · modified
- `apps/mobile/app/owner/index.tsx` · modified
- `apps/mobile/app/support.tsx` · modified
- `apps/mobile/package.json` · modified

### Responsive branding and install assets

- `apps/mobile/assets/bengaluru-1320.webp` · new
- `apps/mobile/assets/bengaluru-640.webp` · new
- `apps/mobile/assets/bengaluru-960.webp` · new
- `apps/mobile/assets/web-icon-192.png` · new
- `apps/mobile/assets/web-icon-512.png` · new

### Shared UI, filters, image requests, navigation and browser state

- `apps/mobile/src/ListingCard.tsx` · modified
- `apps/mobile/src/PortalGuard.tsx` · modified
- `apps/mobile/src/StoreLinks.tsx` · modified
- `apps/mobile/src/api.ts` · modified
- `apps/mobile/src/renter/LocationPicker.tsx` · modified
- `apps/mobile/src/renter/PhotoPager.tsx` · modified
- `apps/mobile/src/renter/SiteFooter.tsx` · modified
- `apps/mobile/src/renter/SiteHeader.tsx` · modified
- `apps/mobile/src/search-state.tsx` · modified
- `apps/mobile/src/ui.tsx` · modified
- `apps/mobile/src/Skyline.tsx` · new
- `apps/mobile/src/Skyline.web.tsx` · new
- `apps/mobile/src/renter/SearchAnswers.tsx` · new
- `apps/mobile/src/search-filters.ts` · new
- `apps/mobile/src/search-location.ts` · new
- `apps/mobile/src/search-location.web.ts` · new
- `apps/mobile/src/use-brand-fonts.ts` · new
- `apps/mobile/src/use-brand-fonts.web.ts` · new

### Public metadata, answer copy, schema validation and page markup

- `packages/shared/src/index.ts` · modified
- `packages/shared/src/portal-pages.d.mts` · modified
- `packages/shared/src/portal-pages.mjs` · modified
- `packages/shared/src/public-answers.d.mts` · new
- `packages/shared/src/public-answers.mjs` · new
- `packages/shared/src/public-shell.css` · new
- `packages/shared/src/public-shell.d.mts` · new
- `packages/shared/src/public-shell.mjs` · new

### Build, smoke, restore, Lighthouse and browser checks

- `e2e/product.spec.ts` · modified
- `scripts/check-cloudflare.mjs` · modified
- `scripts/portal-pages.test.mjs` · modified
- `scripts/serve-web.mjs` · modified
- `scripts/web-meta.mjs` · modified
- `scripts/check-public-catalogue.mjs` · new
- `scripts/check-web-budget.mjs` · new
- `scripts/export-web.mjs` · new
- `scripts/lighthouse-audit.mjs` · new
- `scripts/metrics.mjs` · new
- `scripts/metrics.test.mjs` · new
- `scripts/rehearse-restore.mjs` · new
- `scripts/release-checks.mjs` · new
- `scripts/serve-release-qa.mjs` · new

## Evidence-based readiness scores

These are engineering judgments under a local release rubric. Each named check earns 2 for demonstrated evidence in the stated scope, 1 for incomplete evidence and 0 for missing evidence or a failed requirement. The overall row measures release gates independently. High component scores cannot offset a blocked gate. This rubric does not measure legal compliance, revenue or actual search visibility.

| Area | Score / 10 | Checks and awarded points |
| --- | ---: | --- |
| Performance | 7 | Asset budgets 2, lab layout stability 2, desktop timing 1, reduced image transfer 2, mobile 100 and field acceptance 0 |
| Accessibility | 7 | Automated route checks 2, keyboard and focus 2, responsive text tests 2, text scaling beyond default 1, assistive technology acceptance 0 |
| Technical SEO | 7 | Preview and private exclusions 2, route metadata 2, sitemap and status tests 2, eligible real content 1, production validation 0 |
| GEO and AI discoverability | 5 | Visible sourced product answers 2, structured data consistency 2, public entity facts 1, reviewed locality sources 0, measured external discovery 0 |
| Cybersecurity | 6 | Dependency findings 2, local session controls 2, local secret separation 2, historical revocation 0, independent hosted review 0 |
| API security | 7 | Role isolation 2, input and protected upload tests 2, browser request protections 2, abuse controls tested only locally 1, hosted acceptance 0 |
| Database security | 6 | Local privileges and policy checks 2, independent monitor 2, local paired restore 2, hosted identity validation 0, production recovery rehearsal 0 |
| User experience | 7 | Discovery and recovery states 2, navigation and filters 2, local visit flow 2, measured speed 1, observed conversion outcomes 0 |
| Functional completeness | 6 | Local renter 2, owner 2, administrator 2, hosted genuine inventory journey 0, independent SMTP verification 0 |
| Infrastructure reliability | 4 | Repeatable local restore 2, CI configuration 1, monitoring instrumentation 1, stable hosted health 0, hosted rollback and escalation rehearsal 0 |
| Mobile readiness | 4 | Both platform exports 2, shared contract coverage 1, permission and session review 1, signed apps 0, physical acceptance 0 |
| Overall production readiness | 4 | Local regression and builds 2, security and recovery 1, web quality targets 1, genuine hosted journey and availability 0, signed release approval 0 |

**NO-GO.** Release requires independent evidence for each open gate, including explicit owner acceptance of any performance shortfall.
