# FindNearPG release decision

## Acceptance decision for the working tree based on 2037604

17 December 2026 • The authoritative [acceptance matrix](FINAL_ACCEPTANCE_MATRIX.md) identifies evidence and independent platform decisions. No release percentage is inferred. All 108 paths in the earlier verified release inventory are present and retained. This working tree adds local fixes and reports over `2037604`. The release changes were committed as `77ce9a1` and pushed to `origin/main`. No Cloudflare deployment, DNS change, secret rotation or hosted migration occurred.

| Target | Decision boundary |
| --- | --- |
| Local candidate | **Verified for local review only.** The automated total is 176/176, with 55 PostGIS checks separately. All 20 latest route and device medians meet the score and timing targets; eleven of the latest 100 individual samples scored below 100, with no slower run omitted. See [the test ledger](FINAL_TEST_RESULTS.md) and [full performance report](MOBILE_100_PERFORMANCE_REPORT.md) |
| Hosted staging | **Not accepted.** The deployed workers.dev API identifies itself as production. Isolated staging, independent target database access and a controlled rehearsal remain outstanding |
| Public website | **Hold.** Website-specific dependencies include genuine inventory, incident closure, F-01, tested recovery and alerts, sender and account flows, protected remote CI, authorized domains, human review and release authority. Native signing is independent |
| Android | **Unsigned QA bundles built; release acceptance remains open.** The Android CMake compatibility plugin now pins CMake 3.31.6 and supplies the libc++ linker flags needed by the Windows native build. Renter and owner arm64 QA AABs were built and hashed in `var/qa/apps/`; they are unsigned. Clean Expo Android prebuilds completed for both roles in isolated copies and generated the expected IDs and CMake flags. Play upload signing, device installation, accessibility and store acceptance remain open; see [the test ledger](FINAL_TEST_RESULTS.md) for exact evidence and limits |
| iOS | **Hold separately.** Renter and owner configuration and Hermes exports are verified. This Windows environment produced no signed archive, provisioning profile or TestFlight install |

### Publication and production deployment status

The push to `main` triggers verification only; production uses a separate protected `workflow_dispatch`. A read-only request to the current API returned HTTP 200 with `env=production`; public search returned HTTP 200 with zero listings. The configured API Worker uses the production R2 bucket. The release workflow deploys the API before its published-inventory check, so the current empty result would leave the API updated while the workflow fails that check. The production migration ledger has not been independently verified, and this workflow does not apply migration 013. No release workflow was dispatched and no Cloudflare deployment or production migration was performed. Complete the database and inventory prerequisites in [A2 and A5](OWNER_ACTIONS_REQUIRED.md), then use the protected production workflow.

### What changed the decision evidence

The earlier API errors have been narrowed to a deployed Worker version, two database-check events and a separate OTP POST failure. Current search responses succeeded with zero inventory. The represented host is production-backed, so no staged outage, mail or publication was simulated there. See [the timing and incident record](FINAL_PERFORMANCE_REPORT.md).

Migration 013 and the API must move as a pair. The prior and current APIs rejected each other's ledger. Both worked with their own schemas. A transactional failure and return to the pre-cutover pair were exercised without production writes. [Deploy](DEPLOYMENT_RUNBOOK.md) and [rollback](ROLLBACK_RUNBOOK.md) describe the boundaries, including how to fence later writes.

The remote job failed during restore before deployment. Matching dump and restore tools now run in the database service in the workflow. Its actual GitHub rerun requires an approved source revision. See [the consolidated owner actions](OWNER_ACTIONS_REQUIRED.md) and [operator checklist](PRODUCTION_GO_LIVE_CHECKLIST.md). Only the named target may advance when its dependencies are resolved.

## Historical decision at 2037604, superseded for this working tree

**NO-GO for production** · 17 December 2026 · Rajesh3655/build-findnearpg-from-scratch

This is a local release candidate. Publication is blocked by an unresolved hosted outage, empty public inventory, missing credential retirement evidence, live mail and recovery acceptance, device evidence and unmet performance targets. The candidate includes a new database migration. Deploying an older API against ledger 013 can fail startup. No commit, push, hosted write, secret rotation, DNS change or public deployment was performed.

## Earlier evidence and checklist at 2037604

The detailed counts, findings and scores below preserve the previous release decision. They are historical for this working tree; use the current acceptance summary above and the linked rerun reports for current status.

| Phase | Status | Evidence |
| --- | --- | --- |
| 1. Hosted API | EXTERNALLY BLOCKED | Two prior public 503s, two database-check events and one maintenance event. Latest successful health and Bengaluru reads took 7.9 and 10.4 seconds. The provider cause remains unresolved. Worker and query changes passed locally. |
| 2. Performance | FAILED | Mobile script execution still misses the requested targets. See [all measurements](FINAL_PERFORMANCE_REPORT.md). |
| 3. Inventory | EXTERNALLY BLOCKED | Both live search scopes returned zero. Admin stage counts and isolated publication tests are implemented. No genuine listing was supplied. |
| 4. Role workflows | VERIFIED | Local publication, visits, reviews, moderation, support, account recovery and individual session revocation in [the test report](FINAL_TEST_RESULTS.md). Hosted acceptance is separate. |
| 5. Security | EXTERNALLY BLOCKED | Local controls pass. Credential retirement, effective hosted permissions and independent review remain open. See [security](FINAL_SECURITY_REPORT.md). |
| 6. Recovery | VERIFIED | Isolated 19-table and eight-file restore, ledger upgrade, clean reverse-compatibility drill and independent reader. Production recovery and RPO/RTO remain outstanding. |
| 7. SEO and AI discovery | IMPLEMENTED BUT UNVERIFIED | Public HTML, robots, sitemap, structured answers and status tests passed locally. [Domain and genuine inventory evidence](FINAL_SEO_GAO_REPORT.md) remains open. |
| 8. UX and accessibility | IMPLEMENTED BUT UNVERIFIED | Responsive, keyboard, visual and automated checks ran. Assistive technology and physical acceptance remain open. |
| 9. Mobile | EXTERNALLY BLOCKED | Renter and owner Android and iOS exports verified. No signed release, device or storefront acceptance. |
| 10. Automated QA | VERIFIED | Local 165/165 tests and 102/102 browser scenarios, type checks, lint, advisory review and local builds. Remote workflow approval remains outstanding. |
| 11. Deployment | EXTERNALLY BLOCKED | [Deployment](DEPLOYMENT_RUNBOOK.md) and [rollback](ROLLBACK_RUNBOOK.md) instructions are ready. Production approval and provider-side exercises remain outstanding. |

## Earlier key measurements at 2037604

| Public route | Mobile before → after | Desktop before → after |
| --- | ---: | ---: |
| Home | 78 → 84 | 99 → 100 |
| Search | 66 → 76 | 97 → 100 |
| Listing detail | 69 → 80 | 97 → 100 |
| Terms | 53 → 100 | 97 → 100 |
| Privacy | 57 → 100 | 97 → 100 |

The final candidate has five cold samples for each of ten routes on each device. All 100 runs scored 100 for accessibility and best practices. All 50 eligible samples scored 100 for SEO. Filtered, empty and demonstration pages intentionally remain noindex. Performance hit 100 in 10 of the 20 medians. The mobile discovery bottleneck remains entry-bundle evaluation. Field INP is unknown.

The primary API, repository and Worker total is 165/165. All 34 browser scenarios passed on each of Chromium, Firefox and WebKit. A separate run with PostGIS 3.6.2 passed 54 repeated API tests and confirmed the spatial index. Both Worker builds and 21 Worker tests passed again under Node 24.24.0. Four unsigned mobile exports contain the configured HTTPS URL. The URL still points at the preview API.

## Earlier changes since the handoff

- Removed eager Worker probes while retaining the fail-closed identity and database gate. Improved timeout handling, connection disposal, safe 503 messaging, stage attribution and response redaction. Reduced round trips for search and detail without changing the measured API payloads.
- Added non-demo inventory stage diagnostics, a paged review queue with hide and restore decisions and controlled single-session revocation. Migration 013 records decisions and restricts session access without granting direct session reads. Both supported schemas and the local upgrade were verified.
- Made public policies readable without an application boot. Preserved shared native policy screens. Extended public room, deposit and food facts and constrained social covers. Added opt-in HTTPS-only HSTS with preview exclusion.
- Preserved the simultaneous homepage edits, including the homepage-specific “Bookings” navigation and its explicit test. Other visit surfaces use “Visit requests”. Full wording consistency remains open. The existing `/bookings` route remains compatible.
- Added five-run performance collection, report verification, duplicate render checks, Worker and API failure cases, extended role tests and CI regression budgets. All generated output stays under `var/qa/mission-20261216/`, separate from [the prior release record](PRODUCTION_CANDIDATE_2026-12-16.md).

## Earlier 18-findings review

The scope column identifies what the status covers. A verified local test is not hosted acceptance.

| ID | Status | Evidence and boundary |
| --- | --- | --- |
| 01 Credential retirement | EXTERNALLY BLOCKED | Provider invalidation record, affected-copy assessment and independent security sign-off absent. |
| 02 Hosted controls and recovery | EXTERNALLY BLOCKED | `admin-verify.log`, `admin-monitor.log`, `restore-controls.log` and `rollback-013.log` verify isolated controls. Hosted credentials, backup protection and timed restore remain open. |
| 03 HTTPS | IMPLEMENTED BUT UNVERIFIED | Worker redirect and opt-in HSTS cases pass. Verify DNS, certificates and complete domain coverage before activation. |
| 04 Inventory | EXTERNALLY BLOCKED | `preview.log` reports two real zeros. The new inventory dashboard helps a permitted administrator identify the missing stage. |
| 05 Visit flow | VERIFIED | Local lifecycle includes duplicate handling, date change, confirmation, cancellation, completion, review and moderation. Provider delivery is outstanding. |
| 06 Empty and error states | VERIFIED | Local empty locality, no served city, network disconnection, retry and explicit 503 checks. |
| 07 Search persistence | VERIFIED | Browser history, restored filters, private location handling and device-local saved searches. |
| 08 Skyline | VERIFIED | Responsive 640, 960 and 1320 px WebP sources, one request and measured transfer limits. |
| 09 JavaScript and fonts | FAILED | Web budget passes at 365,004 compressed bytes and two preloaded fonts. Mobile TBT remains above target. |
| 10 Layout stability | IMPLEMENTED BUT UNVERIFIED | Repeated static screenshots, dimensioned assets and measured lab CLS. Field data unavailable. |
| 11 CSP | VERIFIED | Local Worker headers, browser script and no-unsafe-eval checks. Hosted headers must be rechecked on promotion. |
| 12 Trust and visits | IMPLEMENTED BUT UNVERIFIED | Local pricing, owner contact, free request and confirmation guidance. Homepage terminology exception and real content approval remain open. |
| 13 Technical SEO | IMPLEMENTED BUT UNVERIFIED | Local crawler, canonical, social card, schema and sitemap tests. Real inventory and verified domain absent. |
| 14 Analytics | IMPLEMENTED BUT UNVERIFIED | Consent checks, deduplication and p75 calculations tested in isolation. No authorized audience collection or field INP. |
| 15 Locality content | EXTERNALLY BLOCKED | API-backed area facts implemented. Current transport sources, real local inventory and editorial sign-off are absent. |
| 16 App promotion and onboarding | EXTERNALLY BLOCKED | Store states and owner onboarding covered locally. Listing rights, signed binaries and published destinations remain open. |
| 17 Accessibility | IMPLEMENTED BUT UNVERIFIED | 320–1536 CSS pixel browser coverage, enlarged text, keyboard tests and automated audits. Screen readers and actual devices remain open. |
| 18 Release automation | IMPLEMENTED BUT UNVERIFIED | Local checks and protected workflow configuration present. Remote run, protected reviewer settings, signed artifacts and hosted reversal remain open. |

## Earlier engineering scores out of ten

These are judgments using the earlier five-check rubric. Each entry lists five components in order. Two points mean demonstrated in scope, one means partial, zero means missing or failed. The overall release decision uses independent gates. No category offsets missing external acceptance.

| Category | Score / 10 | Components and points |
| --- | ---: | --- |
| Performance | 7 | Asset limits 2, layout 2, desktop timing 1, image delivery 2, mobile targets and field 0 |
| Accessibility | 7 | Automated checks 2, keyboard 2, responsive 2, text scaling 1, assistive technology 0 |
| Technical SEO | 7 | Exclusions 2, metadata 2, XML and status 2, eligible content 1, live validation 0 |
| GAO, GEO and AEO | 5 | Visible answers 2, matching markup 2, public entity facts 1, sourced guides 0, external discovery 0 |
| Content | 6 | Full policies 2, guidance 2, verified room context 1, editorial review 1, transport evidence 0 |
| UI and UX | 7 | Discovery 2, navigation 2, visits 2, speed 1, user observation 0 |
| CTA effectiveness | 6 | Working actions 2, request clarity 2, consistency 1, instrumentation 1, measured conversion 0 |
| Cybersecurity | 6 | Dependency evidence 2, local controls 2, secret separation 2, retirement 0, hosted review 0 |
| API security | 7 | Role isolation 2, validation and files 2, browser request controls 2, rate behavior 1, hosted acceptance 0 |
| Database security | 6 | Local grants 2, independent local reader 2, paired recovery 2, hosted identity 0, target recovery 0 |
| Functional completeness | 6 | Renter 2, owner 2, administrator 2, genuine hosted journey 0, real mail 0 |
| Infrastructure reliability | 4 | Local restore 2, CI 1, monitoring 1, hosted health 0, hosted rollback 0 |
| Mobile readiness | 4 | Exports 2, shared APIs 1, native integration review 1, signing 0, physical testing 0 |
| Overall production readiness | 4 | Local tests and builds 2, security and recovery 1, web goals 1, hosted inventory and availability 0, release approval 0 |

[External evidence and accountable owners](REMAINING_EXTERNAL_REQUIREMENTS.md) lists the consolidated requirements. Maintain the hold until every critical gate is independently verified and the performance shortfall is resolved or explicitly accepted.

## Current working tree record

The current tree contains 41 tracked modifications and 13 untracked paths over `2037604`. It has no staged changes or deletions. The exact status and diff summary are preserved in `var/qa/acceptance-20261217/working-tree-record.txt`. `git diff --check` is clean. The 108-path source comparison from `2efe32ec` through `2037604` remains in `previous-108.txt`, with every path retained. QA logs, raw Lighthouse profiles and fixtures stay separate from signed release evidence. Nothing was committed, pushed or deployed.

## Preserved inventory from 2efe32ec

108 paths differ from revision `2efe32ec4d128196d450f0e49a4cdb8a9ac97842`, including 58 tracked modifications and 50 untracked files. Relative to the 79-path handoff, updated 22, added to scope 29, preserved 57. “Updated” includes edits from concurrent work. “Added to scope” includes tracked files newly modified during this pass. Generated QA evidence is outside Git. `baseline.sha256` and `working-tree.sha256` record bytes in the evidence folder.

| Path | Handoff comparison | Purpose |
| --- | --- | --- |
| `.github/workflows/cloudflare.yml` | Updated | Protect deploy dispatch and add render, browser, paired recovery, budget and Lighthouse checks. |
| `apps/api/db/migrations/013_admin_actions.sql` | Added to scope | Gate review visibility and single-session decisions, append moderation history and index the queues. |
| `apps/api/db/security-expectations.json` | Added to scope | Record only the reviewed changes to the two schemas’ function digests, flags and ACLs. |
| `apps/api/src/app.ts` | Updated | Return redacted errors and distinguish temporary outages, reads and uncertain mutations. |
| `apps/api/src/cloudflare-photo-services.ts` | Preserved | Validate provider processing and deliver bounded photo variants. |
| `apps/api/src/database-security.ts` | Added to scope | Require the complete 013 ledger before serving. |
| `apps/api/src/db.ts` | Added to scope | Remove eager probes and discard sessions after rollback failure. |
| `apps/api/src/node-photo-services.ts` | Preserved | Apply corresponding local photo decoding and sizing checks. |
| `apps/api/src/photo-services.ts` | Preserved | Keep the image delivery contract shared across runtimes. |
| `apps/api/src/routes/admin.ts` | Added to scope | Report inventory stages and expose admin-only paged decisions with fixed reason categories. |
| `apps/api/src/routes/listings.ts` | Updated | Fetch counts with results, return an atomic detail view and list indexable inventory. |
| `apps/api/src/routes/public.ts` | Preserved | Preserve public route and file response boundaries. |
| `apps/api/src/routes/tenant.ts` | Preserved | Preserve renter checks and visit request state transitions. |
| `apps/api/src/security-catalog.ts` | Preserved | Pin read-only settings in one round trip. |
| `apps/api/src/sql.ts` | Added to scope | Project only the owner fields needed for public detail. |
| `apps/api/test/api.test.ts` | Updated | Exercise permissions, concurrency, pagination, rollback, errors and admin actions. |
| `apps/api/test/cloudflare-photo-services.test.ts` | Preserved | Check image binding behavior with isolated input. |
| `apps/api/test/database-security.test.ts` | Added to scope | Require the exact expanded routine and definer counts. |
| `apps/api/test/search-filters.test.ts` | Preserved | Check search filter parsing and matching. |
| `apps/api/test/worker-db.test.ts` | Added to scope | Verify lazy connections, scope enforcement and error propagation. |
| `apps/edge/src/database-gate.ts` | Preserved | Share successful startup verification without sharing in-flight I/O. |
| `apps/edge/src/index.ts` | Updated | Separate failure stages, classify redacted errors and stop encouraging write replay. |
| `apps/edge/test/index.test.ts` | Updated | Check concurrent startup and failed-binding read and write behavior. |
| `apps/mobile/app/_layout.tsx` | Preserved | Split portal UI and coordinate web and native startup. |
| `apps/mobile/app/(tabs)/_layout.tsx` | Preserved | Keep visit navigation consistent across tabs. |
| `apps/mobile/app/(tabs)/account.tsx` | Preserved | Align account action labels and navigation. |
| `apps/mobile/app/(tabs)/bookings.tsx` | Updated | Clarify visit requests and sign-in actions. |
| `apps/mobile/app/(tabs)/index.tsx` | Updated | Preserve concurrent responsive homepage, discovery, CTA and skyline adjustments. |
| `apps/mobile/app/(tabs)/search.tsx` | Preserved | Retain URL and saved state, accurate filters and distinct search recovery states. |
| `apps/mobile/app/admin/index.tsx` | Added to scope | Display inventory gaps and launch review and session management. |
| `apps/mobile/app/legal/privacy.tsx` | Added to scope | Render shared privacy sections and original date. |
| `apps/mobile/app/legal/terms.tsx` | Updated | Render shared terms and original date. |
| `apps/mobile/app/listing/[id].tsx` | Preserved | Reserve photo space and explain contact and visit actions. |
| `apps/mobile/app/owner/index.tsx` | Preserved | Clarify owner visit actions. |
| `apps/mobile/app/support.tsx` | Preserved | Keep answers and support terminology consistent. |
| `apps/mobile/assets/bengaluru-1320.webp` | Preserved | Provide the 1320 px responsive skyline source. |
| `apps/mobile/assets/bengaluru-640.webp` | Preserved | Provide the 640 px responsive skyline source. |
| `apps/mobile/assets/bengaluru-960.webp` | Preserved | Provide the 960 px responsive skyline source. |
| `apps/mobile/assets/web-icon-192.png` | Preserved | Provide the 192 px install icon. |
| `apps/mobile/assets/web-icon-512.png` | Preserved | Provide the 512 px install icon. |
| `apps/mobile/metro.config.js` | Added to scope | Delay production web module initialization while preserving native settings. |
| `apps/mobile/package.json` | Preserved | Keep export tooling and mobile dependencies aligned. |
| `apps/mobile/src/AdminActivity.tsx` | Added to scope | Provide on-demand pages, confirm decisions, report errors and refresh administration. |
| `apps/mobile/src/api.ts` | Updated | Expose inventory counts and variant photo requests. |
| `apps/mobile/src/ListingCard.tsx` | Preserved | Use sized listing imagery and clear discovery actions. |
| `apps/mobile/src/PortalGuard.tsx` | Preserved | Enforce role-aware navigation. |
| `apps/mobile/src/renter/GuestPrompt.tsx` | Added to scope | Use Visit requests in the guest sign-in action. |
| `apps/mobile/src/renter/LocationPicker.tsx` | Updated | Preserve the concurrent location interaction and layout changes. |
| `apps/mobile/src/renter/PhotoPager.tsx` | Preserved | Handle responsive detail photo loading. |
| `apps/mobile/src/renter/SearchAnswers.tsx` | Preserved | Present shared discovery answers. |
| `apps/mobile/src/renter/SiteFooter.tsx` | Preserved | Expose browse, help and policy links at responsive sizes. |
| `apps/mobile/src/renter/SiteHeader.tsx` | Updated | Keep keyboard behavior and preserve the simultaneous homepage label choice. |
| `apps/mobile/src/search-filters.ts` | Preserved | Normalize and persist search constraints. |
| `apps/mobile/src/search-location.ts` | Preserved | Provide the native search location adapter. |
| `apps/mobile/src/search-location.web.ts` | Preserved | Synchronize shareable URL state while protecting private location input. |
| `apps/mobile/src/search-state.tsx` | Preserved | Retain user-selected search state across navigation. |
| `apps/mobile/src/Skyline.tsx` | Preserved | Preserve native skyline behavior. |
| `apps/mobile/src/Skyline.web.tsx` | Preserved | Request the responsive skyline variant in browser. |
| `apps/mobile/src/StoreLinks.tsx` | Updated | Preserve variant publication state and concurrent store layout. |
| `apps/mobile/src/ui.tsx` | Preserved | Improve shared labels, interaction and loading states. |
| `apps/mobile/src/use-brand-fonts.ts` | Preserved | Use native brand font loading. |
| `apps/mobile/src/use-brand-fonts.web.ts` | Preserved | Use web font styling without redundant blocking work. |
| `apps/site-edge/cloudflare.config.ts` | Added to scope | Keep HSTS opt-in and indexing off on preview. |
| `apps/site-edge/src/catalogue.ts` | Updated | Bound anonymous reads through body consumption, render room facts and build paged inventory XML. |
| `apps/site-edge/src/index.ts` | Updated | Enforce hostname, HTTPS, indexing, static negotiation and safe upstream failure states. |
| `apps/site-edge/test/index.test.ts` | Updated | Exercise public and private responses, indexing, HSTS, room facts and cover metadata. |
| `docs/DEPLOYMENT_RUNBOOK.md` | Added to scope | Specify environment, staging, migration, release and monitoring procedures. |
| `docs/FINAL_PERFORMANCE_REPORT.md` | Added to scope | Compare profiles, all cold samples and medians. |
| `docs/FINAL_PRODUCTION_READINESS.md` | Added to scope | Record the decision, issue status, scores and full change inventory. |
| `docs/FINAL_SECURITY_REPORT.md` | Added to scope | Describe control verification, telemetry and open security gates. |
| `docs/FINAL_SEO_GAO_REPORT.md` | Added to scope | Record content eligibility, truth boundaries and crawler checks. |
| `docs/FINAL_TEST_RESULTS.md` | Added to scope | Record local tests, browser behavior, production builds and unmet checks. |
| `docs/PRODUCTION_CANDIDATE_2026-12-16.md` | Preserved | Preserve the earlier candidate and its evidence. |
| `docs/REMAINING_EXTERNAL_REQUIREMENTS.md` | Added to scope | Consolidate required external evidence and accountable owners. |
| `docs/ROLLBACK_RUNBOOK.md` | Added to scope | Document compatible recovery, rollback, rehearsal and escalation. |
| `e2e/product.spec.ts` | Updated | Exercise multi-role publication, discovery, support, accessibility, review visibility and session revocation. |
| `package-lock.json` | Preserved | Reproduce the workspace dependency graph and overrides. |
| `package.json` | Preserved | Provide release QA commands and pinned tooling. |
| `packages/shared/src/index.ts` | Preserved | Keep shared validation and public API contracts compatible. |
| `packages/shared/src/policies.d.mts` | Added to scope | Type shared legal policy data. |
| `packages/shared/src/policies.mjs` | Added to scope | Keep one source for the complete policy sections and dates. |
| `packages/shared/src/portal-pages.d.mts` | Preserved | Type public metadata and route helpers. |
| `packages/shared/src/portal-pages.mjs` | Updated | Generate canonical, social image, crawler and structured data output. |
| `packages/shared/src/public-answers.d.mts` | Preserved | Type public answers. |
| `packages/shared/src/public-answers.mjs` | Preserved | Keep visible FAQ and structured answers consistent. |
| `packages/shared/src/public-shell.css` | Updated | Style responsive public HTML, policies and catalogue without layout jumps. |
| `packages/shared/src/public-shell.d.mts` | Preserved | Describe the public shell contract. |
| `packages/shared/src/public-shell.mjs` | Updated | Serve public navigation and readable policies directly, keeping interactive routes intact. |
| `playwright.config.ts` | Preserved | Select isolated browser engine, test origin and reduced motion. |
| `README.md` | Preserved | Document local checks and guarded test setup. |
| `scripts/check-cloudflare.mjs` | Preserved | Require healthy API, inventory and excluded preview in deployment checks. |
| `scripts/check-lighthouse.mjs` | Added to scope | Enforce cold-run regression floors and accessible, indexable home behavior. |
| `scripts/check-public-catalogue.mjs` | Preserved | Exercise JS and non-JS search, images and duplicate request counts. |
| `scripts/check-public-render.mjs` | Added to scope | Compare repeated renders and ensure controls fit after image decoding. |
| `scripts/check-web-budget.mjs` | Preserved | Verify bundle sizes, font preloads and compression integrity. |
| `scripts/ci-lighthouse.json` | Added to scope | Set the two fixed local CI pages. |
| `scripts/export-web.mjs` | Preserved | Isolate production web export from server environment settings. |
| `scripts/lighthouse-audit.mjs` | Updated | Collect cold reports, traces and timing medians for odd sample sizes. |
| `scripts/lighthouse-report.mjs` | Added to scope | Validate sample completeness, raw metrics and digests and generate linked device reports. |
| `scripts/metrics.mjs` | Preserved | Summarize validated consented event and performance records. |
| `scripts/metrics.test.mjs` | Preserved | Check privacy exclusions, duplicate handling and p75 calculation. |
| `scripts/portal-pages.test.mjs` | Updated | Verify crawler, policy content, app boot and release gates. |
| `scripts/rehearse-restore.mjs` | Preserved | Restore the isolated PostgreSQL and uploads fixture and verify both. |
| `scripts/release-checks.mjs` | Preserved | Validate genuine public inventory and preview directives. |
| `scripts/release-lighthouse.json` | Added to scope | Keep the complete reproducible ten-route matrix for approved release CI. |
| `scripts/serve-release-qa.mjs` | Preserved | Exercise the actual site handler against loopback assets and API. |
| `scripts/serve-web.mjs` | Preserved | Serve local role-specific exports with guarded isolation. |
| `scripts/web-meta.mjs` | Preserved | Produce web metadata, cached assets and responsive style and font delivery. |
