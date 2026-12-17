# Go-live checklist

17 December 2026 • A checkmark applies only to the environment named. Use [the matrix](FINAL_ACCEPTANCE_MATRIX.md) for decisions and [A1–A10](OWNER_ACTIONS_REQUIRED.md) for authority. Record UTC, environment ID, source revision, build hashes, test counts, redacted evidence location and reviewer for each remaining check. Do not promote on an empty entry.

## Before staging

- [x] Preserve the 108 paths in the existing release candidate, isolate local database and uploads, inspect remote CI and record the actual deployed versions and configured bindings.
- [x] Exercise restricted roles, security monitor, transaction failure, restore, incompatible ledger rejection and rollback on disposable PostgreSQL. See [the paired procedure](ROLLBACK_RUNBOOK.md).
- [x] Verify anonymous form submission, advanced filters, location selection, listing handoff, support, deletion navigation, invalid success handling and manual retry across three engines.
- [ ] Run protected remote CI on the approved revision. Confirm the service container runs both PG clients, the backup comparison passes and no deployment occurs on a verification run. Review actual environment reviewers and rollback rights.
- [ ] Close F-01 with the provider record and independent review. Check least privilege and MFA for privileged users. Verify the target's trusted TLS and owner, service, runtime and independent monitor identities.
- [ ] Confirm isolated staging names, origins, approved recipients, uploads, auth secrets, service bindings, schedules, caching and indexing exclusion. Compare actual project and resource identifiers against production. Stop on overlap. No seed or reset command is for a shared target.

## Hosted acceptance window

- [ ] Capture baseline and candidate versions. Agree request budget and stop limits first. In the authorized window exercise one fresh start and a sequential warm set per API and site route, then repeat on a separate cold start. Record requested and completed counts, status distribution, malformed successes, environment, median, p95, maximum and failure rate. Separate direct and bound reads, zero-result and populated queries. Store no user data or raw query strings.
- [ ] Verify health, all-city and Bengaluru search, a real locality, a known empty locality, one approved property and cover, missing property, role-specific protected reads and wrong-role rejection. Every result must match the fixture or approved inventory. Never count an eventual retry as first-attempt success.
- [ ] Correlate the earlier two 503s, maintenance and OTP 500 to database and provider evidence. Compare startup checks, pool utilization and saturation, TLS, role grants, query plans, scheduled cleanup and cold recovery. In staging test a rejected startup and restored binding. Confirm 503, no-store, bounded reads, no automatic mutation replay and successful subsequent startup. Record an actual page and recovery acknowledgment. Hold on unexplained 5xx or recorded limit breach.
- [ ] Verify protected catalog fingerprint, migration ledger, post-cutover permissions and independent monitor after the [coordinated migration](DEPLOYMENT_RUNBOOK.md). Time restoration of an encrypted database and matching objects to a separate destination. Reconcile hashes, permissions, subsequent changes and deletion jobs, then prove failback within the agreed limits.
- [ ] Check authenticated sender records, delivery to the controlled inbox, resend invalidation, cooldown and expiry, invalid-code limits, single use, password reset, old-session rejection, sign-out and deletion. Compare anonymous responses for unknown and known addresses. Exercise a controlled mail failure and verify a redacted alert. Reconcile the inbox before requesting a replacement.
- [ ] Complete the [owner intake and publication workflow](OWNER_PROPERTY_ONBOARDING.md). Test owner submission, private proof, return and approval, anonymous visibility, amended availability, authorized withdrawal, renter visit, owner decision, notification, receipt and administration. Record the authorized role and outcome of each step.
- [ ] Run authoritative keyboard, zoom and screen-reader review including overlays, focus return, errors, enlarged text, reduced motion and low-vision contrast. Check guest, signed-in renter, owner and administrator at narrow, tablet and desktop widths. Capture only redacted results.

## Public website change window

- [ ] Approve the domain, contacts, privacy, retention, locality evidence and accessibility review. Verify DNS ownership, valid certificates, redirect destination, role-specific cookies, allowed origins, HTTPS, security headers, canonical URLs, sharing images and 404/503 semantics.
- [ ] Verify genuine published inventory **before** any API promotion. Shape checks cannot establish owner consent. Match public rent, availability and geography to the approved record. Confirm image access without direct bucket exposure.
- [ ] Pin the reviewed revision, backup checkpoint, compatible rollback pair, accepted performance results, on-call owner, monitoring and explicit authorization for the migration, routing, deployment and indexing steps. Execute the deployment runbook under the approved window. Mobile signing is independent.
- [ ] Verify each active version and post-change reads. Repeat five cold runs per affected route and device on the approved origin. Check responsive variants, layout, protected actions, logs and alerts before increasing traffic. Keep private, interactive, demo, filtered and all preview pages excluded.
- [ ] After public approval, validate sitemap and canonical listings, submit through the authorized Search Console property and collect consented field LCP, CLS and INP. Treat field data, crawl coverage and search inclusion as follow-up evidence.

## Physical-device acceptance

### Android QA artifacts

Unsigned arm64 QA bundles are available for review:

| Role | Artifact | SHA-256 |
| --- | --- | --- |
| Renter | `var/qa/apps/FindNearPG-renter-qa-unsigned.aab` | `7D6F364012CF710D9F94F9EC61B36AF2FAC6E4AF7C6DEC425A864BF3E96A2E41` |
| Owner | `var/qa/apps/FindNearPG-owner-qa-unsigned.aab` | `C16D13779244E0997684433307920D3DCD99DB4B499C797A924DDE276D210E10` |

These are QA outputs, not signed release artifacts. The matching hash files and build records are under `var/qa/apps/` and `var/qa/acceptance-20261217/`. Clean Android Expo prebuilds completed for both roles in isolated `prebuild-owner-final/` and `prebuild-renter-final/` copies; their generated Gradle files contain the role app IDs, CMake 3.31.6 and both libc++ arguments. Use the Android signing action in [A8](OWNER_ACTIONS_REQUIRED.md) before uploading or installing a release candidate.

Run every relevant case separately for each **renter and owner** build. Record OS, device, artifact digest, exact version, signing identity fingerprint, approved API, store channel and evidence ID. Use a matching staging build for destructive tests. Never distribute a debug-signed release.

- [ ] Install approved Android internal builds on a phone and tablet and iOS TestFlight builds on an iPhone and iPad. Verify fresh install, upgrade, cold and warm launch, offline start, slow connection and recovery.
- [ ] Compare Android merged permissions, iOS privacy strings and entitlements against the role. Check the renter's optional foreground location, approximate selection, denial and manual fallback. Check owner photo selection, cancellation and upload. Reject unnecessary background location, broad library, microphone or camera access.
- [ ] Verify role-specific sign-in, secure persistence after force quit and restart, recovery, remote revocation, sign-out, reinstall behavior and access denial across roles. Confirm expired credentials cannot restore a session. Check that release builds contain no local code display or emulator host.
- [ ] Open `findnearpg://` and `findnearpg-owner://` with valid and invalid destinations on cold and warm launches. Test wrong-role and signed-out return paths. Verify domain associations separately if HTTPS app links are approved. A custom scheme alone proves no such association.
- [ ] Complete a visit and owner response in the approved environment. With push disabled confirm no permission prompt and in-app updates. If enabled verify explicit opt-in, refusal, delivery, tap routing, background behavior, token removal on sign-out and no delivery to a previous user.
- [ ] Test TalkBack and VoiceOver, focus order, enlarged text, rotation, safe areas and reduced motion. Review crash output and privacy disclosures. Require independent Android and iOS approval before any corresponding store submission.
