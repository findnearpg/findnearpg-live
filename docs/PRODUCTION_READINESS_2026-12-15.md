# FindNearPG production readiness · 15 December 2026

**Release on hold.** All local checks listed below passed. The release still needs credential revocation evidence, an authorized staging rehearsal, signed apps, device checks and operational approval. The QA review below did not change production data or store listings. A separate Cloudflare `workers.dev` bootstrap was deployed afterward; see the [deployment record](operations/CLOUDFLARE_BOOTSTRAP_2026-12-15.md). A generated `AUTH_SECRET` is now stored in the API Worker; the API remains unavailable until its rotated database credentials and SMTP secret are configured.

## Review package

[Website ZIP](../var/qa/e2e-production-readiness-20261215/FindNearPG-web-review.zip) · [SHA-256](../var/qa/e2e-production-readiness-20261215/FindNearPG-web-review.zip.sha256) · [Changed files](../var/qa/e2e-production-readiness-20261215/working-files.csv)

The local archive contains 87 exported web files and four Node server modules for all three portals. It requires a separate Fastify API. It contains no APK, API credentials or database. The build's download list is empty. The store and APK controls display “Coming soon” until the release for each app is available. [Desktop preview](../var/qa/apps/apps-store-section-production-desktop.png) · [Phone preview](../var/qa/apps/apps-store-section-production-mobile.png)

The source was the working tree on `main` at `71f0a19`, including pre-existing uncommitted work. The archive hash is `cd6011d9419dcd651f281fdb443a0465a54850daa30cc8023d35717283c44dd0`. The evidence applies to this local review. Bind the approved revision, lockfile and final build hashes together before release.

## Local verification

| Area | Evidence |
| --- | --- |
| API, database and configuration | 119 tests passed across 10 Vitest files on loopback `findnearpg_test`. Staging and production processes with explicit `APP_ENV` rejected a missing authentication secret without reading local environment files. |
| Web server | 5 Node tests passed, covering portal metadata, URL validation, missing and unlisted packages, GET and HEAD responses, attachment headers and role restrictions with isolated test files. |
| Browser | All 19 Edge cases passed twice, including a full run after the web rebuild. Tested separate portal sessions, recovery, signup, failed requests, moderation, file uploads, visits, reviews, account deletion, keyboard navigation, automated accessibility and widths from 320 to 1440 px. The final API change affected only hosted configuration and was covered by the subsequent API tests. |
| Web export and package | `npm run web:build` passed. Compared all 91 extracted files with their originals. Started the archive locally in production mode and verified portal entry pages, indexing, six sitemap entries, unknown host rejection, redirects, missing downloads, invalid paths and HTTP 502 on unavailable API. |
| Mobile | Renter and Owner resolved to `in.findnearpg.app` and `in.findnearpg.owner`. All four Android/iOS Hermes exports passed offline using a reserved HTTPS test origin. These are QA bundles. No signed release binary was created. Android's signing tool identified both existing local APKs as Android Debug. ADB reported zero devices. |
| Configuration exposure | A targeted byte scan found no matches for configured server-only values of at least eight characters across the 91 package files and 138 native export files. Seven environment keys were considered. The test origin was present in all four mobile bundles. This check cannot establish historical credential revocation. |
| Static analysis | Workspace TypeScript, lint and Git whitespace checks passed. npm audit reported zero known dependency vulnerabilities at scan time. |

The browser suite used a separate seeded loopback database, separate uploads and local mail. Automatic approval review blocked cleanup of the QA database and uploads under its command policy. They remain on this machine. The QA preview and ADB server were stopped. The original preview remained on 3000 and 4000.

Earlier runs exposed a test that checked the owner profile before inheritance, and one invocation lacked the two required loopback test URLs. The corrected runs passed. Console warnings included color-variable precedence and Git line-ending conversion on Windows.

## Work still required for launch

1. **Security and staging.** The [two owner records](PHASE5_OWNER_HANDOFF.md) are absent. Security needs to document rotation and independent rejection of the historical database credential. Infrastructure needs to identify the isolated staging target, sanitized database and uploads, recovery scope and permitted window. Rehearse migration, rollback, access controls, SMTP, storage, rate limits, load and recovery there.
2. **Apps and downloads.** Supply the approved HTTPS API origin and both EAS project identities through the build environment. Verify the release signers, signed Play, iOS and direct Android candidates, store publisher and listing IDs. Complete [mobile and physical accessibility checks](MOBILE_APPS.md) including actual installation and updates, TalkBack and VoiceOver. Verify each downloaded APK against its approved SHA-256 before enabling the link.
3. **Release and operations.** Confirm privacy review, alerts, support ownership, rollback authority and independent acceptance using the [operations checklist](PRODUCTION_OPERATIONS_CHECKLIST.md). Review the full change set and rerun the checks on the release revision. Deployment and app submission require separate instructions.

## Changes in this review

- Website and downloads — `apps/mobile/src/StoreLinks.tsx`, `apps/mobile/src/store-links.css`, `packages/shared/src/web-portals.mjs` and its declaration file, `scripts/web-meta.mjs`, `scripts/app-downloads.mjs`, `scripts/serve-web.mjs`.
- Build and API configuration — `apps/mobile/eas.json`, `apps/api/src/config.ts`. The existing `apps/mobile/store-apps.json` settings keep public downloads disabled.
- Regression coverage — `scripts/app-downloads.test.mjs`, `apps/api/test/release-config.test.ts`, `e2e/product.spec.ts`, `package.json`.
- Release instructions — [Web portals](WEB_PORTALS.md), [mobile apps](MOBILE_APPS.md), [runbook](RELEASE.md), [release decision](FINAL_RELEASE_DECISION.md) and this report.

To withdraw a download, clear its URL, remove the corresponding release file from the build input, rebuild and restart the web server with the matching export. For a wider rollback, restore the previous reviewed server and export as a pair and recheck the three origins. No schema migration is required by these changes.
