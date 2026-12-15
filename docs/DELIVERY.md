# FindNearPG verification report

## Phase 5 authorization handoff · 12 December 2026

**NOT READY FOR PRODUCTION.** This is a documentation-only handoff for `6f10a8e24b32`. No new application candidate or Git commit was created. Start with the [owner report](PHASE5_OWNER_HANDOFF.md), [security administrator form](operations/phase5-security-administrator.md) and [infrastructure owner form](operations/phase5-infrastructure-owner.md). A separate unsigned review bundle is at `var/qa/FindNearPG-phase5-owner-handoff-6f10a8e24b32.zip` with its adjacent checksum. The handoff carries no signed decisions.

| Local check performed | Phase 5 result |
| --- | --- |
| HEAD and index | `71f0a1941932fd7921ebe68f1f5999ffc4e08919` on main, ahead two relative to local origin/main. Zero staged paths. No fetch. |
| Phase 4 ZIP and sidecar | `var/qa/FindNearPG-phase4-6f10a8e24b32.zip`, SHA-256 `d0bb971d5d88246439ad8c0eea7a2b4915f9a9c3aefd4b72b39cebe69d1cabba` matched the supplied value and sidecar. CRC passed. |
| Manifest verification | 179/179 internal digests and 135/135 source hashes checked against exact path sets. Source manifest SHA-256 `6f10a8e24b322af10a79fa2f220ebfe78f835374acad2b56fab67c796ebc93d8`. |
| Lockfile | SHA-256 `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` matches the retained source. |
| Intake comparison | All top-level package documentation matched the incoming reports. After line-ending normalization the source subtree differed from the working checkout in `.env.example`, `apps/mobile/tsconfig.json`, `scripts/serve-web.mjs` and historical `docs/RELEASE.md` only. The archived source remains authoritative. |
| Authorization and physical evidence | No signed A or B. All 104 nested worksheet fields blank. All 320 device cases unexecuted. The 107 automated passes, audits and build evidence belong to the prior phases. |

### Preserved intake inventory

The following 12 modified and 22 untracked paths were recorded before writing. No path was staged. Earlier changes to the environment template, mobile TypeScript configuration and local web launcher remain separate from the candidate. The two columns below are independent lists.

| Modified at intake | Untracked at intake |
| --- | --- |
| `.env.example` | `apps/api/db/migrations/011_deletion_job_user_index.sql` |
| `apps/api/package.json` | `apps/api/db/security-expectations.json` |
| `apps/api/src/db.ts` | `apps/api/scripts/database-security.ts` |
| `apps/api/src/server.ts` | `apps/api/src/database-security.ts` |
| `apps/api/test/api.test.ts` | `apps/api/src/security-catalog.ts` |
| `apps/api/test/reset-db.ts` | `apps/api/test/database-security.test.ts` |
| `apps/mobile/tsconfig.json` | `docs/ACCESSIBILITY_TEST_RESULTS.md` |
| `docs/AUDIT.md` | `docs/CREDENTIAL_REMEDIATION.md` |
| `docs/DELIVERY.md` | `docs/DATABASE_RECOVERY_EVIDENCE.md` |
| `docs/RELEASE.md` | `docs/DATABASE_SECURITY_CONTROL_MATRIX.md` |
| `package.json` | `docs/DATABASE_SECURITY_ENFORCEMENT.md` |
| `scripts/serve-web.mjs` | `docs/DATABASE_SECURITY_MONITORING.md` |
|  | `docs/DATABASE_SECURITY_REGRESSION_RESULTS.md` |
|  | `docs/FINAL_RELEASE_DECISION.md` |
|  | `docs/LOAD_TEST_EVIDENCE.md` |
|  | `docs/MOBILE_RELEASE_EVIDENCE.md` |
|  | `docs/PHASE3_COMPATIBILITY.md` |
|  | `docs/PRODUCTION_OPERATIONS_CHECKLIST.md` |
|  | `docs/STAGING_INVENTORY.md` |
|  | `docs/operations/phase3-access-regression.sql` |
|  | `docs/operations/restrict-runtime-temp.sql` |
|  | `docs/operations/runtime-inventory.sql` |

Phase 5 extends the eleven requested reports and adds only the three handoff documents linked above to the working files. Existing ZIP files and sidecars remain separate. The handoff includes `evidence/intake.json` for preservation checks and an unchanged copy of the 320-case worksheet. Reviewers should keep completed owner records in the approved restricted system.

## Phase 4 database security delivery · 12 December 2026

**NOT READY FOR PRODUCTION.** The local package is `var/qa/FindNearPG-phase4-6f10a8e24b32.zip`. Its adjacent `.zip.sha256` identifies the complete ZIP. Use top-level reports. Historical `source/docs/RELEASE.md` belongs to the retained source baseline.

| Identity | Verified value |
| --- | --- |
| Git HEAD and parent | `71f0a1941932fd7921ebe68f1f5999ffc4e08919` and `c4386b8d2acb7565c38ac334f170b4bd32b2b13c`. No new commit or staged changes. |
| Phase 3 input | `8b66a875e64e`, ZIP SHA-256 `64a5885227a94a7cb80ad9967b9e6a6a6b05ccbf4e1d1527688309dcf98ea44d` |
| New candidate | 135 source files, `source.sha256` digest `6f10a8e24b322af10a79fa2f220ebfe78f835374acad2b56fab67c796ebc93d8` |
| Unchanged lockfile | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` |

The extracted Phase 3 snapshot received only four edits (`package.json`, `apps/api/package.json`, `apps/api/src/db.ts`, `apps/api/src/server.ts`) and five additions under `apps/api/` (`db/security-expectations.json`, `scripts/database-security.ts`, `src/database-security.ts`, `src/security-catalog.ts`, `test/database-security.test.ts`). The other 126 source files match Phase 3. Working changes to `.env.example`, `scripts/serve-web.mjs` and `apps/mobile/tsconfig.json` remain separate and preserved. This working directory is dirty. Only the manifest identifies the tested candidate.

**Locally verified.** Clean dependency install, lint, TypeScript, dependency audit with zero reported vulnerabilities, 107/107 API and unit tests, public and private catalog profiles, migration order, 011 reversal and reapplication, startup denial, actual health and redacted monitoring. The [test record](DATABASE_SECURITY_REGRESSION_RESULTS.md) maps individual controls to results. [Enforcement](DATABASE_SECURITY_ENFORCEMENT.md), [matrix](DATABASE_SECURITY_CONTROL_MATRIX.md) and [monitoring](DATABASE_SECURITY_MONITORING.md) describe limits and operator procedures. Browser and mobile verification were outside this phase.

Verify the sidecar, archive CRC, exact `SHA256SUMS` file list and every internal digest, then the manifest digest above and all `source/` entries. An integrity checksum conveys no owner approval. The [decision](FINAL_RELEASE_DECISION.md) lists blocked external checks.

### Phase 4 integrity and redaction

The candidate was checked against the extracted source. Each of the five extended reports retains the earlier lines in order. All four older ZIP files and four sidecars matched their intake hashes. The local Git scan covered 617 objects, including 108 outside the local refs, reflogs and index. The known historical value still matches the unreachable blob documented under F-01. There is no evidence of provider rotation. No staged files were present.

Gitleaks 8.30.1 reported six generic matches in `security-expectations.json`. Two were table ACL fingerprints for auth sessions and email tokens. Four were policy fingerprints for the two auth-session policies across both profiles. Regenerating the reference in memory from the private and public disposable catalogs reproduced the file byte for byte. No scanner rule was suppressed. This review covers the local package and repository only.

## Historical delivery record

## Phase 3 independent delivery · 12 December 2026

**NOT READY FOR PRODUCTION.** Review `var/qa/FindNearPG-phase3-8b66a875e64e.zip` and the adjacent `.zip.sha256`. The prior packages are retained. Phase 3 identifies the verification run. The tested application is still Phase 2.

| Input | Independently checked identity |
| --- | --- |
| Source parent | `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` |
| Documentation HEAD | `71f0a1941932fd7921ebe68f1f5999ffc4e08919`, no new commit |
| Phase 2 ZIP | `1d23c63c279728c83681f03f2e2421ed3c31d345e68bab9c9624068fc9689430` |
| Source manifest SHA-256 | `8b66a875e64ec6c15a956fe916ff12d678ffe860c74647b95920f4184ca3273d`, 130 files rehashed after testing |
| Lockfile SHA-256 | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` before and after installation |

### New run on the extracted source

The input ZIP passed CRC, independent SHA-256 and all 157 internal comparisons. Both earlier packages passed 222 and 21 internal comparisons. Every input report and operator script matched the intake workspace. The [compatibility report](PHASE3_COMPATIBILITY.md) describes the difference between the archived candidate and the working directory.

| Action | Phase 3 result |
| --- | --- |
| Clean `npm ci --no-fund` | 794 packages installed and 798 audited on Windows, Node 24.14.1, npm 10.8.1. |
| `npm run lint`, `npx --no-install eslint scripts e2e playwright.config.ts` and `npm run typecheck` | All passed. All three workspace type checks ran. |
| `npm test` | 83/83 passed, eight files, 16.51 seconds. Includes migration, auth, OTP, recovery, session revocation, access, deletion, shared counters, upload reconciliation and admin pagination. |
| Local web export and `npm run test:e2e -- --reporter=list` | 11/11 passed in 1.3 minutes with one Edge worker. Includes owner creation, moderation, tenant booking and review, support, recovery, keyboard, automated axe checks, enlarged text, accessible names, account deletion and responsive layouts. See `evidence/browser.json`. |
| Production-mode `npm run web:build` | Exit 0. The new export matched all 79 original web files, 2,686,623 bytes, three HTML script references and 26 decoded Brotli pairs. No production export error or warning was observed. Local build and browser logs included a non-fatal NO_COLOR/FORCE_COLOR warning. |
| Production export smoke check | Edge loaded the actual static export through the isolated preview. The standalone `/account-deletion` entry and reload returned 200 with the deletion screen visible. Two same-origin API requests, no external requests observed, no page errors or failed assets. The authenticated deletion flow also passed in the local E2E build. |
| Environment and redaction | Web uses relative `/api`. The build used a reserved invalid synthetic origin and production mode. Preview and production mobile validators rejected the missing, HTTP, path and local-inbox inputs. Synthetic API failure returned a correlated generic error without test markers. No real endpoint, SMTP delivery or production proxy verified. |
| `npm audit --audit-level=low` | Exit 0, zero reported known vulnerabilities at execution. This does not cover undisclosed issues or server configuration. |
| Security checks | Gitleaks 8.30.1 with full redaction, local refs/reflogs, empty staged diff, working paths and web/package exports. The scanner archive matched the retained release checksum list. A separate known-value and pattern pass covered unreachable Git objects and confirmed F-01 remains open. |
| Database | PostgreSQL 15.20 ran on a fresh loopback cluster. [Privilege, drift, migration and recovery evidence](DATABASE_RECOVERY_EVIDENCE.md) and [query comparisons](LOAD_TEST_EVIDENCE.md) are local only. All task-owned preview and database listeners were stopped. |

### Package checks

The Phase 3 inventory has 242 checksum entries plus the manifest itself. The archive checks compare all 130 source files with the original Phase 2 archive, all 79 generated web files with the new build digests, and the top-level reports with the reviewed working files. The external checksum accompanies the archive to avoid a self-referential digest.

The top-level reports document this run. `source/` is the unchanged Phase 2 snapshot, including older reports, `web/` is the newly built output and `evidence/` contains sanitized measurements. No personal uploads, live configuration, dump, credentials or private signing files are required. The separate SHA-256 sidecar covers the complete ZIP. Compare it, validate CRC and match the exact file set and every digest in `SHA256SUMS`. Verify `source.sha256` independently against the source manifest above and all 130 source paths. The sidecar is an integrity check, not an identity signature.

## Retained Phase 2 delivery

## Phase 2 delivery · 12 December 2026

**NOT READY FOR PRODUCTION.** The local candidate is `8b66a875e64e`. No new Git commit was authorized. `var/qa/FindNearPG-phase2-8b66a875e64e.zip` and its separate `.sha256` sidecar are independent of the earlier packages. Start with its top-level reports. Files under `source/docs` reflect the original pinned source.

| Identity | Evidence |
| --- | --- |
| Original source and documentation | `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` and `71f0a1941932fd7921ebe68f1f5999ffc4e08919` |
| New source inventory SHA-256 | `8b66a875e64ec6c15a956fe916ff12d678ffe860c74647b95920f4184ca3273d` across 130 files. This is the SHA-256 of `source.sha256`, sorted by relative path with LF endings. |
| Lockfile SHA-256 | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` |
| Pinned evidence ZIP SHA-256 | `91581001fdaf24054728f78a3709037793771c424993dc7c7d529549493150d9`. No prior archive or checksum replaced. |

All 129 baseline Git blobs were verified in an isolated export. Only `apps/api/src/db.ts`, `apps/api/test/api.test.ts`, `apps/api/test/reset-db.ts` and the new `apps/api/db/migrations/011_deletion_job_user_index.sql` differ in the source snapshot. The manual DBA script is an operator control outside the app migration runner. Prior user changes to local startup, the environment template, mobile TypeScript and reports were preserved separately.

| New local verification | Result |
| --- | --- |
| `npm ci --no-fund --prefer-offline` | 794 packages installed, 798 audited, zero known issues reported at install. |
| `npm run lint --workspace @findnearpg/api` and `npm run typecheck --workspace @findnearpg/api` | Both exited successfully. |
| `npm test` on a dedicated PostgreSQL 15.20 cluster | 83/83 tests across eight files passed in 21.07 seconds. The three new cases cover TEMP denial under login and request role, refusal after temporary privilege drift and the partial-index definition. The guarded test reset restricts only its newly created loopback database. |
| DBA procedure and startup | Inventory-only default, wrong-target denial, fingerprint mismatch, residual-grant rollback, successful scoped change and replay denial verified. Unexpected membership, database CREATE and direct TEMP failed startup verification. Health returned 200 afterward. |
| Migration 011 | Applied, reversed and reapplied with a preserved job marker. [Catalog evidence](DATABASE_RECOVERY_EVIDENCE.md) and [synthetic comparisons](LOAD_TEST_EVIDENCE.md) show the scope. |
| Repository and security | Local integrity and known-value scanning repeated. The unreachable credential remains. No provider credential was exercised. |

The API change warrants the new local regression run. The earlier 11 browser tests, web export and paired recovery belong to `c4386b8`. They were not repeated or attributed to the new snapshot. The temporary cluster was stopped. No hosted, physical-device or production result exists for this candidate.

## Original pinned verification record

**NOT READY FOR PRODUCTION** · 12 December 2026

## Latest isolated verification · 12 December 2026

The [release decision](FINAL_RELEASE_DECISION.md) uses this run. Older handoff results below are retained for comparison. The original ZIP is unchanged. The separate evidence supplement is `var/qa/FindNearPG-evidence-c4386b8.zip` with a SHA-256 sidecar. It contains the current reports, aggregate local evidence and operator worksheets, without an executable signed release.

| Identity | Verified value |
| --- | --- |
| Source commit | `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` |
| Source tree | `a45ad1a0f7f7869b36815a12c55d35e137017edb` |
| Documentation HEAD | `71f0a1941932fd7921ebe68f1f5999ffc4e08919`, sole parent is the source. Only the three original reports changed. |
| Lockfile SHA-256 | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` before and after clean installation |
| Original review ZIP SHA-256 | `7ca0e6acf183710da98fddf1d40826c417a3728a76bd5ff6613c9c9fd5b4753c` |
| Tools | Windows, Git 2.54.0.windows.1, Node 24.14.1, npm 10.8.1, PostgreSQL 15.20, Playwright with Edge, Gitleaks 8.30.1 |

The working checkout started with six unstaged files. Three were earlier report updates. The others were `.env.example` comments, `scripts/serve-web.mjs` local PostgreSQL startup and `apps/mobile/tsconfig.json` include/format changes. These were excluded from testing. The actual environment files were left alone. A fresh Git archive supplied all 129 source files, each verified by its Git blob ID before installation and again after testing. No test edits, staged changes or new candidate commit were made.

| Check executed | Result and scope |
| --- | --- |
| Git and package | Strict full fsck returned zero exit with unreachable objects documented under [F-01](CREDENTIAL_REMEDIATION.md). Original ZIP CRC, all 222 checksum entries and 129 source files, including package manifests, matched. |
| `npm ci --no-fund` | Passed. 794 packages added and 798 audited. |
| `npm audit --audit-level=low` | Passed with zero reported known vulnerabilities at run time. No assurance about undisclosed defects or transitive behavior. |
| `npm run lint` and `npx --no-install eslint scripts e2e playwright.config.ts` | Both passed. |
| `npm run typecheck` | Passed in all three workspaces. |
| `npm run db:setup` and `npm test` | Disposable loopback databases and separate SCRAM logins. 80 of 80 tests passed across eight files in 20.37 seconds. Covered migration guards, TLS parsing, session and OTP lifecycle, password upgrades, access boundaries, listings, booking, moderation, deletion, upload and limit handling. |
| Local `npm run web:build` and `npm run test:e2e -- --reporter=list` | Healthy local preview. 11 of 11 passed with one Edge worker in 1.5 minutes. Included tenant, owner, admin, guest, support, responsive and web accessibility checks. |
| Production-mode `npm run web:build` | Passed with a reserved invalid test origin. All 79 files and 2,686,623 bytes matched the original package, including 26 verified Brotli pairs. No deployment or live API check. |
| Static review and scans | Reviewed config, auth and request pools, SQL grants, definer functions, migration logic, upload handling, log paths and mobile profiles. Redacted Gitleaks scope and the independent full-object finding are in [credential evidence](CREDENTIAL_REMEDIATION.md). No external penetration test. |
| Configuration and error injection | In-process simulated store failure returned a generic 500 and matching request ID, with no injected marker or generated auth secret in captured logs. Mail transport checks and both mobile profile validation sets passed with synthetic inputs. |
| Database and storage | [New restore](DATABASE_RECOVERY_EVIDENCE.md) matched normalized data and two files. Read-only inventory rejected a wrong database. Direct runtime probes found TEMP access before a scoped local hardening trial. One missing FK index remains. |
| Native inventory | [Manifest and signer evidence](MOBILE_RELEASE_EVIDENCE.md) excludes the debug APK. No device sessions or distribution builds. |

The preview and both task-created database clusters were stopped. The preview launcher exited after its child processes were deliberately stopped. All task ports and the temporary ADB listener were checked clear. Previous two-process and index benchmarks below were not rerun as hosted performance tests. No staging or production evidence has been inferred from any local run.

## Controlled release handoff

The review package is `var/qa/FindNearPG-RC-c4386b8.zip` with a separate `.sha256` checksum. It is a local review artifact outside version control. Verify the archive against the separately supplied digest before extracting it. With Node 22 or newer, run `node verify.mjs` from the extracted directory. The internal checksum inventory detects missing, changed and extra files. Checksums alone cannot authenticate the publisher.

| Package area | Contents and scope |
| --- | --- |
| `source/` | Exact 129-file export of `c4386b8`, including the documentation as it existed then. Use the top-level reports for the decision. |
| `web/` | Retained production-mode export from the verified source workspace. All 79 files total 2,686,623 bytes. All 26 Brotli pairs matched, all three HTML script targets existed and the deletion bundle was present. No server database, auth-secret or SMTP setting names were detected by the targeted scan. |
| `docs/` | Updated audit, verification report and release procedures. |
| `evidence/` | Redacted local inventory, recovery results, configuration checks, web integrity checks, original merged Android manifest and repository provenance. |
| `operations/` | Read-only staging inventory, pending non-secret owner inputs and physical-device worksheet. All owner-supplied values remain unset. |

The archive excludes Git internals, real environment files, installed dependency trees, private credentials, database backups, user uploads and debug binaries. The web exporter places 18 PNG assets under `web/assets/node_modules/`. No signed APK, AAB or IPA is included. The application source and lockfile remain pinned to the commit below. The web export was rechecked from its retained build directory. No original per-file web digest was available for independent comparison with build time.

### Repository evidence

At intake, `main` was clean at `71f0a1941932fd7921ebe68f1f5999ffc4e08919` (tree `586e3cbe70a0fee0ce78910a4060e8d0368bf7f3`). Its only parent was the verified source. Only the three reports differed. Local ancestry was `d2f98aa → dd71b83 → c4386b8 → 71f0a19`. The checkout was not shallow, and its cached upstream pointed to `dd71b83`. No remote refresh was performed. Both candidate commits were unsigned. Object identity and integrity were verified without claiming signer identity.

During preparation separate unstaged changes appeared, including edits to `apps/mobile/tsconfig.json`, `.env.example` and `scripts/serve-web.mjs`. They were preserved and excluded from the source archive. The package is an export of the pinned commit with the current reports supplied separately. The working directory cannot be used as a clean copy of the tested revision.

The initial `git fsck --full --strict --unreachable` exited zero. There were 370 blobs, 170 trees and four commits. Local refs and reflogs reached 481 of 544 objects. The remaining 36 blobs and 27 trees were also scanned. Gitleaks 8.30.1 reported zero hits for the tracked export and local history. A separate in-memory pattern and known-value check confirmed one unreachable credential in `56702fbd`. It remains an open incident. The two exported trees and the retained test workspace matched their respective tracked files byte for byte. No pending user edits were present.

### Additional checks performed for this handoff

- **Restore and recovery.** On a fresh loopback-only PostgreSQL 15.20 cluster, the prior synthetic archive was restored, backed up again in custom format, and restored atomically to a second empty database. Matching data-only exports, counts, constraints and two restored file hashes were verified. The control copy was unchanged. The second restore and comparison took 2.73 seconds for this small fixture. This excludes provisioning, migration and service recovery and establishes no recovery budget.
- **Backup evidence.** The new synthetic backup SHA-256 was `e5a2df55e11202dc479b672678f05b4fbde05ead28ea7f389e7432a004589e8b`. Both normalized data exports had SHA-256 `a82ee8cf0e31ecc0619ea56e1d0b28dcf13adfed55a5a03be399a8e92235f077`. A truncated copy failed the digest comparison. The inventory stopped when the expected database name differed. All 17 legacy tables had RLS enabled, all 18 foreign keys were validated, and all 17 definer functions had a configured search path with no public execute grants. There were seven legacy migration records and no sequences. Loopback transport did not exercise hosted TLS. The temporary server was stopped.
- **Configuration and error handling.** Both mobile profiles rejected a missing endpoint, HTTP, an API path and local inbox mode. Both accepted a synthetic HTTPS origin. With production settings and fake inputs, an in-process Fastify request with a simulated store failure returned a generic 500, the configured CORS origin and a request ID matching the error log. Synthetic markers in the query, headers, payload and thrown error were absent from the captured log and response. The mail options required verified TLS 1.2 or newer. No SMTP connection or remote health check occurred.
- **Device and artifact inventory.** Android build tools 36.0.0 verified the local APK signature and identified a debug signer. It was excluded. No release signing profile, linked EAS project, signed iOS artifact or macOS builder was supplied. ADB had zero entries, and the Windows device inventory had no iPhone or iPad. The task-started ADB daemon was stopped.
- **External work.** Project discovery checked account metadata only. No authorized staging target, existing-data backup, load profile, recovery budget, provider rotation receipt, production endpoint evidence or monitoring access was established. No staging migration, hosted load or recovery exercise, real email, device session, cloud build, submission or deployment ran.

The checks below are the previously completed source verification. The release package review did not rerun the entire implementation suite.

## Candidate and scope

| Identifier | Verified value |
| --- | --- |
| Local candidate commit | `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` |
| Tested Git tree | `a45ad1a0f7f7869b36815a12c55d35e137017edb` |
| `package-lock.json` SHA-256, Git bytes | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` |
| Environment | Windows, Node 24.14.1, npm 10.8.1, PostgreSQL 15.20 on loopback, Edge via Playwright |

The source review covered 119 changes including configuration, dependencies, assets, documentation and tests. It included database access, migrations, session storage, upload paths, authentication, mobile and web configuration, and workflow tests. The candidate was accepted for local verification only. There is no independent release sign-off or formal risk acceptance.

A fresh `git -c core.autocrlf=false archive` preserved line endings. All 129 exported files matched their staged blob IDs before installation and after testing. The commit tree matched the verified tree. Only `.env.example` was present. All tests used synthetic local data. A separate evidence commit changes only this report, [AUDIT.md](AUDIT.md) and [RELEASE.md](RELEASE.md). The source commit above is the reference for the results below.

## Final local checks

| Check | Result and scope |
| --- | --- |
| `npm ci --no-fund` | Passed. Installed 794 packages and audited 798. |
| `npm audit --audit-level=low` | Zero reported vulnerabilities at run time. |
| `npm run lint` and `npx --no-install eslint scripts e2e playwright.config.ts` | Both passed. |
| `npm run typecheck` | Passed for the API, shared types and mobile app. |
| `npm test` | **80/80** in eight files, 33.20 s. Dedicated loopback reset and runtime logins. Includes password upgrades, OTP, sessions, RLS, moderation, booking, deletion, upload recovery and rate limiting. |
| `npm run db:setup` and local `npm run web:build` | Passed on a separate disposable database. Same-origin preview with local mail sink and isolated uploads. |
| `npm run test:e2e -- --reporter=list` | **11/11** in Edge, about 1.5 minutes. Guest search, recovery, tenant shortlist, owner uploads, admin approval, booking, review, support, deletion, accessibility and responsive screens. |
| Production `npm run web:build` | Passed with `NODE_ENV=production`, `EXPO_PUBLIC_APP_ENV=production` and `EXPO_PUBLIC_API_URL=https://api.example.invalid`. Web uses same-origin `/api`. Export contained 79 files including the account deletion bundle. Hosted API, CDN and ingress remain untested. |
| Teardown | Local preview, API processes, disposable database server and task-started ADB server stopped. No listeners on 3312, 4312, 4341, 4342, 55439 or 5037 at final check. |

## F-08 · Authentication performance

Two batches per case sent HTTP requests to `/api/auth/signin` using distinct synthetic users, a local five-connection pool and the shared limiter. Each response had to create a session. The check also verified a v2 hash in PostgreSQL after every request. All 60 requests succeeded. Latencies are nearest-rank milliseconds from batch start through response parsing. Throughput is successful requests divided by total batch wall time.

| Concurrent requests | Samples per path | v2 p50 / p95 | v2 requests/s | Legacy upgrade p50 / p95 | Upgrade requests/s |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2 | 415 / 425 | 2.38 | 389 / 636 | 1.95 |
| 4 | 8 | 321 / 360 | 11.60 | 396 / 582 | 8.18 |
| 10 | 20 | 630 / 871 | 11.06 | 858 / 1,239 | 8.04 |

These short samples include cold starts and queueing. At two samples the reported p95 is simply the maximum. The selected concurrency levels are exploratory. API security and SRE still need the expected peak, upgrade mix, sustained load and latency budget on staging.

## F-10 · Accessibility

Edge passed forward and reverse tab checks across sign-in fields and submit. With DOM text doubled, the tenant Saved PGs, owner New listing and administrator All requests controls stayed within horizontal bounds, accepted focus and supported Tab and Shift+Tab. Axe covered discovery, search, sign-in and account. Responsive tests exercised five viewport widths from 320 to 1440 px.

ADB returned no attached device and no physical iOS session was available. **TalkBack, VoiceOver, hardware keyboards and native large text are unverified for every role.** The device matrix in [RELEASE.md](RELEASE.md) belongs to mobile QA.

## F-12 and F-13 · Two-process drills

Two independent Node API processes used the same disposable database, synthetic authentication secret and local upload directory.

- The first drill exposed an unintended route collision. The candidate now groups authentication explicitly and isolates independent route limits. Signup and verification used two local slots. A 61-request OTP burst across the two instances took 387.9 ms with 58 HTTP 200 and three 429 responses. The total was exactly 60 successes in one local window. Restarting a process retained the 429 response. Temporarily making only the counter table unavailable returned generic HTTP 500. Restoring the table restored 429 enforcement.
- Two store objects produced all counts 1–64 once under contention. Of 5,002 expired buckets, cleanup removed 5,000 then one, skipping a locked row. After rollback it removed the final row and preserved an active key. This exercises atomicity and bounded cleanup. Hosted lock waits, pool limits, long outages, forwarded client IPs and the lower hosted authentication budget remain open.
- An owner uploaded through A. B, restarted A and A pointed at a restored directory copy all returned HTTP 200 for the protected file. SHA-256 matched before and after recovery. Deleting through B removed the active copy and left the snapshot bytes intact. A restored snapshot therefore needs deletion reconciliation.
- Restart alone left an unreferenced image. Offline reconciliation quarantined the aged fixture, preserved its bytes and returned zero candidates on rescan. Regression coverage also verifies a mismatched plan cannot move files and protects live references, pending jobs, recent files and unrelated names. There is no scheduled purge.
- Storage and failover here share one Windows host. The exercise cannot establish cross-host consistency, encrypted backup restoration, recovery objectives or survival of volume loss. The storage owner and SRE must repeat those checks in staging.

## F-14 · Query plans and writes

The disposable database used migrations 001–010. All ten SQL files matched the candidate after line-ending normalization. At measurement time the fixture had 20,000 users, 10,000 properties, 10,000 rooms and the row counts below. After `ANALYZE`, each selective equality lookup used its migration 008 bitmap index scan. Execution times from `EXPLAIN (ANALYZE, BUFFERS)` reflect warm shared buffers.

| Foreign key | Rows | Lookup ms | Without index ms | With index ms | Write increase |
| --- | ---: | ---: | ---: | ---: | ---: |
| `owner_profiles.verified_by` | 10,000 | 0.064 | 25.23 | 40.68 | 61.2% |
| `shortlists.property_id` | 100,000 | 0.063 | 44.24 | 61.54 | 39.1% |
| `booking_requests.room_type_id` | 50,000 | 0.054 | 60.91 | 77.03 | 26.5% |
| `reviews.tenant_id` | 25,000 | 0.051 | 59.02 | 73.40 | 24.4% |
| `moderation_events.actor_id` | 50,000 | 0.060 | 54.95 | 70.87 | 29.0% |
| `support_requests.user_id` | 50,000 | 0.061 | 54.20 | 69.00 | 27.3% |

Write times are medians for inserting 10,000 rows into paired empty temporary copies made with `LIKE … INCLUDING ALL`. One copy omitted only the index under study. One warm-up pair preceded six alternating trials. The source indexes stayed intact. This isolates incremental maintenance in a small bulk insert. It excludes normal WAL, foreign-key triggers, network latency, growth and concurrent writes. A preliminary generic single-index comparison was superseded by these table-specific measurements. Staging volume and distribution were unavailable.

## Migration and mobile evidence

- **F-02** — Restored the synthetic custom backup into another empty disposable database and ran both plan and apply with the candidate. The copy compared counts, all source columns and identifiers for 16 tables, checked constraints and sequences and verified two referenced files by SHA-256. The synthetic fixture included three users, property and room data, bookings, a review, moderation and support. The source stayed intact as the rollback target. The original installation's data and migration history remain unverified.
- Backup SHA-256 was `020b2135497e727c3c600a584031d7d74a2506c27d3952f7661c9f4d841d6e6a`. Before and after the copy, the source `public` data-only dump excluding random restrict markers had SHA-256 `fa10fb6e77af0610873118634523124b157a049f5f9f0d9758b4498adf90a571`.
- **F-06/F-18** — Earlier Android prebuild and `:app:processReleaseMainManifest` succeeded. App configuration, EAS configuration, mobile package manifest and lockfile matched the candidate byte for byte. The rechecked merged XML had SHA-256 `5a23a8212630596ea4187270efe8f2b1f7bac39ef56d85eb7116fd80390d4572`. It contained Internet, network state and the app's own dynamic receiver permission. No signed Android artifact was verified. The generated local Gradle configuration used debug signing.
- The earlier iOS configuration resolved bundle ID `in.findnearpg.app`, build number `1` and a photo-library purpose string. Windows skipped iOS generation. There is no verified EAS project link, archive, signed IPA or device result. These platform checks predate the source commit and are limited to configuration and the retained manifest.

## F-01 and F-17 · Repository review

[GitLeaks 8.30.1](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1) was checksum-verified before use. Redacted scans of the candidate export, staged changes, local history including reflogs and exported web bundle reported zero detections. A separate in-memory pass checked credential patterns and the known historical value and its URL encoding across local blobs, commits, tags and candidate files. It confirmed one **unreachable** blob `56702fbd` containing the old password. Other assignment matches were database configuration fixtures. No credential was sent to a provider for verification. Scanners cannot establish revocation or cover external clones, remote-only history and CI caches.

After committing the tested tree, `git status --porcelain=v1 --untracked-files=all` listed only the three reports. Verify the original documentation commit with `git diff --name-only c4386b8d2acb7565c38ac334f170b4bd32b2b13c 71f0a19`. Only these three Markdown files should appear. A clean final working tree produces no porcelain output. Ignored local configuration and build products are outside that check.

The security owner must supply rotation and investigation evidence. See [the finding register](AUDIT.md) for root causes, affected files and residual risks, and [the release runbook](RELEASE.md) for the responsible roles and acceptance evidence. No hosted environment, store submission or deployment was used.
