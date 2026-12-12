# FindNearPG verification report

**NOT READY FOR PRODUCTION** · 12 December 2026

## Candidate and scope

| Identifier | Verified value |
| --- | --- |
| Local candidate commit | `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` |
| Tested Git tree | `a45ad1a0f7f7869b36815a12c55d35e137017edb` |
| `package-lock.json` SHA-256, Git bytes | `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59` |
| Environment | Windows, Node 24.14.1, npm 10.8.1, PostgreSQL 15.20 on loopback, Edge via Playwright |

The local review covered the 119 pending source, configuration, dependency, asset, documentation and test changes in the candidate. It included database access, migrations, session storage, upload paths, authentication, mobile and web configuration, and the workflow tests. The candidate was accepted for local verification only. There is no independent release sign-off or formal risk acceptance.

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

After committing the tested tree, `git status --porcelain=v1 --untracked-files=all` listed only the three reports. Verify the documentation commit with `git diff --name-only c4386b8d2acb7565c38ac334f170b4bd32b2b13c HEAD`. Only these three Markdown files should appear. A clean final working tree produces no porcelain output. Ignored local configuration and build products are outside that check.

The security owner must supply rotation and investigation evidence. See [the finding register](AUDIT.md) for root causes, affected files and residual risks, and [the release runbook](RELEASE.md) for the responsible roles and acceptance evidence. No hosted environment, store submission or deployment was used.
