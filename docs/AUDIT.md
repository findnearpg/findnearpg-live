# FindNearPG release blocker remediation audit

## Phase 5 authorization review · 12 December 2026

**NOT READY FOR PRODUCTION.** No signed record was supplied for either decision. The review covered local evidence for `6f10a8e24b32`. See the [owner report](PHASE5_OWNER_HANDOFF.md) for the evidence inspected, exact missing fields and return procedure.

| Gate | Evidence and result | Owner action |
| --- | --- | --- |
| F-01 · High · Blocked | [Credential record](CREDENTIAL_REMEDIATION.md) and ten empty rotation fields. No affected project confirmation, independent rejection, log review or approval for repository cleanup. The Phase 4 historical Git finding remains open. | Security administrator to supply [record A](operations/phase5-security-administrator.md). Verify before considering separately authorized cleanup. |
| F-05, F-02 and F-04 · High · Blocked | [Staging record](STAGING_INVENTORY.md) and 32 empty staging fields. No authorized hosted identity, matched backups, permissions or role inventory. Local catalog checks confer no hosted assurance. | Infrastructure owner to supply [record B](operations/phase5-infrastructure-owner.md). DBA verifies identity and scope before any staging activity. |
| F-06, F-10, F-12, F-13, F-14, F-16 and release approval | No new signed builds, device results, distributed-service evidence, workload or recovery limits, index approval or monitoring attestations. | Mobile, QA, DBA, SRE, support and release owners must close their separate gates in the [decision](FINAL_RELEASE_DECISION.md). |

No external scope was inferred. This review did not repeat the completed test suite, retrieve credentials or modify application code or infrastructure. All earlier findings remain subject to their documented evidence requirements.

## Phase 4 security enforcement · 12 December 2026

**NOT READY FOR PRODUCTION.** The proposed source is `6f10a8e24b32`. The earlier reports remain below. [Results](DATABASE_SECURITY_REGRESSION_RESULTS.md) and the [control matrix](DATABASE_SECURITY_CONTROL_MATRIX.md) distinguish implemented controls from operator evidence.

| Finding | Evidence and affected files | Owner and required action |
| --- | --- | --- |
| F-04 · High · Locally verified, hosted blocked | Earlier `apps/api/src/db.ts` checked reachable names, flags and ownership without checking email grants, PUBLIC execution, delegation or shortlist RLS. `database-security.ts`, `security-catalog.ts`, `db/security-expectations.json` and `server.ts` now reject all four. Independent CLI and startup blocked 18 scripted changes and an additional same-signature body edit. All restorations passed. | Security and DBA must validate the role graph, owner/service separation, provider roles, TLS, approved profile and real journeys on authorized staging. Require a failed promotion rehearsal. |
| F-16 · Medium · Pending owner approval | `apps/api/scripts/database-security.ts` provides one-shot read-only verification and monitoring. No hosted job, alert test, incident acknowledgement or promotion policy is verified. | Operations and release engineering must approve and prove the [monitoring procedure](DATABASE_SECURITY_MONITORING.md) and [mandatory deployment sequence](DATABASE_SECURITY_ENFORCEMENT.md). |
| F-01 · High · Blocked | The local object scan still identifies the known historical credential in unreachable blob `56702fbd`. Reachable/reflog and staged Gitleaks scans returned no findings. This does not prove revocation. | Security administrator must supply signed provider rotation, rejection and investigation evidence. No secret was retrieved for authentication or used in testing. |
| F-14 · Pending DBA review | `011_deletion_job_user_index.sql` remains byte-identical. Local rollback and reapplication passed. Phase 3 synthetic linked writes took 13.6–18.0% longer and produced 36.3–40.6% more WAL despite faster lookup and parent deletion. | DBA must compare representative staging reads, writes, WAL, locks and recovery before approval. |

**Staging and production** remain unverified. All other external gates in the [decision](FINAL_RELEASE_DECISION.md) remain open. No user interface, migration or deployed infrastructure was changed in this phase.

## Historical audit record

## Phase 3 independent review · 12 December 2026

The final documentation scan covered 144 working paths and 610 local Git objects, including 60 unreachable blobs and 48 unreachable trees. The only historical-value match was blob `56702fbdab42a5d084d0dc310bda7a203df3d780`. The other assignment matches mapped to synthetic database configuration tests. Counts reflect the local snapshot at scan time. No cleanup, authentication attempt or remote verification was performed.

**NOT READY FOR PRODUCTION.** [Phase 3 verification](DELIVERY.md) tests the exact Phase 2 archive source, `8b66a875e64e`. The [change comparison](PHASE3_COMPATIBILITY.md) covers all four application changes and both original operator controls. No new application commit was created.

| Finding and severity | Phase 3 evidence | Remaining risk, owner and acceptance |
| --- | --- | --- |
| F-04 high and F-11 medium | Fresh cluster denied 20 restricted operations, including privileged role changes, internal functions, raw email, RLS bypass and DDL. Normal workflows passed. Both direct and inherited residual TEMP caused ACL rollback. | The application startup check missed four [administrator-induced drift cases](DATABASE_RECOVERY_EVIDENCE.md). The new [read-only regression](operations/phase3-access-regression.sql) rejected all four. It is separate from startup. DBA and SRE must establish ongoing review, verify the actual logins and enforce these checks on the authorized target. |
| F-14 low | The 011 partial index was used in 36/36 observed parent deletes. Linked inserts took 13.6–18.0% longer and generated 36.3–40.6% more measured WAL in two local distributions. | DBA must review [staging write costs and lock duration](LOAD_TEST_EVIDENCE.md) before approving 011. No hosted benefit is established. |
| F-02 high and F-13 medium | Order, idempotence, rollback, forced lock failure, reapplication and synthetic recovery passed. All 19 tables and nine file references matched. | Original customer snapshots, paired rollback, erasure replay and durability across hosts require authorized DBA and storage-owner evidence. |
| F-17 low and F-10 medium | The independent run passed 83 API/unit and 11 Edge cases, web accessibility automation, workspace checks and a production-mode export. | Release engineering must review and approve the actual revision. Accessibility QA still needs both signed physical builds and assistive-technology evidence. |
| F-01 high and F-07 medium | Redacted scans and all-object comparison found the same one historical blob. Its parent tree remains outside the checked local refs, reflogs and index. | Security must complete [provider revocation, access-log and copy review](CREDENTIAL_REMEDIATION.md). Ignored environments were excluded and no provider was queried. |
| F-05 and F-06 high, F-03 high, F-08, F-09, F-12, F-15 and F-16 medium | No new external authority. Local application tests and configuration checks supply no hosted or native evidence. | Infrastructure, API, mobile, operations and privacy owners retain the [earlier mandatory gates](FINAL_RELEASE_DECISION.md). No exception is accepted. |

The Phase 2 startup query verifies roles, flags, TEMP, CREATE and selected ownership. It is neither a complete privilege audit nor continuous monitoring. The initial defaults on the migrated private schema passed the separate regression. Tests changed only a disposable cluster under administrator control. No evidence showed that the restricted login could make those changes.

## Earlier Phase 2 assessment

## Phase 2 gate changes · 12 December 2026

**NOT READY FOR PRODUCTION.** Candidate `8b66a875e64e` is a separate uncommitted local source snapshot. The findings below supersede the corresponding earlier statuses for this snapshot. No staging or production permission was granted. [Decision](FINAL_RELEASE_DECISION.md) · [Test record](DELIVERY.md).

| Finding | Action and observed evidence | Status, responsible role and next verification |
| --- | --- | --- |
| F-01 high, F-07 medium | In-memory object and path matching found the same historical blob and tree only. Local pointers preserved separately. | BLOCKED. Security administrator must document rotation, rejection, audit interval, copy review and [approved cleanup](CREDENTIAL_REMEDIATION.md). |
| F-02, F-05 high | Inspected both worksheets, documentation, configuration and owner response. No approved project, data pair or permission. | BLOCKED. Infrastructure and data owners must complete [19 required inputs](STAGING_INVENTORY.md) and authorize each operation. |
| F-04 high, F-11 medium | `apps/api/src/db.ts` checks effective rights. The [manual ACL procedure](operations/restrict-runtime-temp.sql) rolled back a residual-grant trial. Seven direct denials and normal health passed locally. | Local correction verified. Hosted BLOCKED. DBA must prove restricted login, provider-role isolation, TLS, grants and [ACL rollback](DATABASE_RECOVERY_EVIDENCE.md) before adoption. |
| F-14 low | `apps/api/db/migrations/011_deletion_job_user_index.sql` adds a partial index. Real FK trigger trial, index rollback, reapplication and isolated write comparisons completed. | Local migration verified. DBA must assess [measured write cost](LOAD_TEST_EVIDENCE.md) and staging plans before approval. |
| F-03 high, F-08, F-09, F-12, F-13 and F-15 medium | Candidate API tests exercised the local workflows under the corrected ACL. No external mail, storage or staging traffic. | Hosted NOT TESTED. Service owners must verify erasure, delivery, cross-host limits, queues, durability and recovery within signed budgets. |
| F-06 high, F-10 and F-18 medium | No new signer, artifact or device record. Local Android digest remains debug-only. | BLOCKED. Mobile and QA must verify both signed artifacts and all physical journeys. |
| F-16 medium, F-17 low | Operational inputs absent. Candidate is identified by SHA-256, without an approved commit. | BLOCKED. SRE must supply operational evidence. Release engineering needs explicit approval for a reviewed commit, complete verification and independent acceptance. |

## Baseline audit for c4386b8

**NOT READY FOR PRODUCTION** · 12 December 2026

**Candidate identity and measurements** are in [DELIVERY.md](DELIVERY.md).

## Latest independent review · 12 December 2026

**Decision remains [NOT READY FOR PRODUCTION](FINAL_RELEASE_DECISION.md).** This register updates the detailed historical findings below. Six files had unstaged edits at intake. Earlier clean-tree observations and object counts describe different snapshots. All new regression results apply to `c4386b8`. No staging or production check is verified.

| Finding and severity | Status and evidence | Accountable role | Required action and pass criterion | Remaining limitation |
| --- | --- | --- | --- | --- |
| F-01 High · exposed database password | BLOCKED. One unreachable blob and referencing tree confirmed in [investigation](CREDENTIAL_REMEDIATION.md). | Security lead and provider admin | Rotate, drain sessions, verify rejection independently, review access and rescan affected copies. | No provider proof or external copy inventory. |
| F-02 High · existing-data transition | BLOCKED. [Synthetic restore](DATABASE_RECOVERY_EVIDENCE.md) matched data and two files. | DBA and storage owner | Rehearse authorized copy and rollback. Match rows, keys, relations, sequences, file hashes and post-freeze writes. | Original installation and snapshots unknown. |
| F-03 High · deletion | Locally verified. API and browser tests covered confirmation, revocation, associated data and cleanup. | API and privacy leads | Demonstrate retry to completion, old-session denial and non-resurrection after hosted restore. | Retention approval and multi-host recovery pending. |
| F-04 High · database privilege boundary | BLOCKED. Direct local probes denied permanent DDL but initially permitted TEMP. See below. | DBA and security | Prove least privilege including no temporary or permanent DDL, distinct principals, trusted schemas, validated TLS and policy denials on actual target. | Local hardening trial has no hosted effect. |
| F-05 High · hosted environment | BLOCKED. [Owner inventory](STAGING_INVENTORY.md) lacks authorized identifiers. | Infrastructure owner | Approve isolated target and restore permissions. Verify both origins, configuration and role workflows there. | No staging execution. |
| F-06 High · signing | BLOCKED. Only a [debug APK](MOBILE_RELEASE_EVIDENCE.md) was verified. | Mobile release lead | Match approved signers, package metadata and endpoints on both signed internal builds. Install and cold-start on real devices. | No profiles, authorized builder or signed RCs. |
| F-07 Medium · ignored secrets | Locally verified. Environment variants ignored and template tracked. | Repository maintainer | Retain ignore checks and redacted export and object scans on each revision. | Ignores cannot protect prior objects or external copies. |
| F-08 Medium · password security | Locally verified. Legacy upgrade and malformed-parameter cases passed. | API security and SRE | Meet approved sustained sign-in and legacy-upgrade budgets under production-like load. | [Capacity inputs](LOAD_TEST_EVIDENCE.md) missing. |
| F-09 Medium · mail | Locally verified TLS configuration. | Mail operator | Verify encrypted delivery, expiry, resend, failure and bounce handling at an approved sink. | No sender or relay proof. |
| F-10 Medium · accessibility | BLOCKED. Web checks passed. [Physical matrix](ACCESSIBILITY_TEST_RESULTS.md) has zero completed journeys. | Accessibility QA | Complete 20 journeys per platform and document each applicable mode and defect retest. | No physical device evidence. |
| F-11 Medium · email privacy | Locally verified. Direct email read denied with SQLSTATE 42501 and guarded function tests passed. | DBA and API security | Repeat self/admin visibility and unrelated-user denial via actual role and provider paths. | Provider grants unknown. |
| F-12 Medium · distributed limits | Locally verified. Shared counters and bounded cleanup passed. Prior two-process restart retained 429. | SRE and API owner | Verify proxy attribution, quotas across hosts and restarts, cleanup and fail-closed outage recovery within budgets. | Same-host results only. |
| F-13 Medium · uploads | Locally verified. Hash recovery, quarantine guard and private upload cases passed. | Storage owner | Prove cross-host authorization, durable failover and paired restore with deletion replay. | No hosted storage or job history. |
| F-14 Low · FK indexes | Open. 47 valid indexes, one unindexed referencing column. | DBA | Measure deletion plans and write overhead at approved scale and verify a reviewed index change or document acceptance. | Prior six-index measurements omit this FK. |
| F-15 Medium · queue pagination | Locally verified beyond 100 records. | Admin QA | Reconcile IDs across large staging queues and page changes with no lost items or unauthorized access. | Live distributions unknown. |
| F-16 Medium · operations | BLOCKED. Local failure injection redacted markers. [Operations controls](PRODUCTION_OPERATIONS_CHECKLIST.md) unverified. | SRE and support lead | Demonstrate monitoring, alert receipt and escalation, privacy handling and rollback with accountable coverage. | No production attestations. |
| F-17 Low · candidate drift | Pinned export locally verified. [Fresh suite](DELIVERY.md) passed. | Release engineer | Review all working changes separately, scan final index and freeze approved clean source and lock hashes. | Working copy has pending edits. |
| F-18 Medium · manifest | Locally verified on retained merged XML. | Android release engineer | Compare final signed artifact permissions, backup rules and exported handlers with the approved list. | Release binary unavailable. |

### Additional evidence affecting existing findings

- **F-04** — `apps/api/src/db.ts` and `apps/api/db/migrations/009_runtime_role.sql` do not establish an effective ban on database TEMP. A freshly provisioned test login created a temporary table. A disposable database ACL change made the same probe fail with 42501. The [read-only role inventory](operations/runtime-inventory.sql) also checks extra memberships, schema creation and ownership. The DBA must review database-wide effects before any grant change. No request handling code or policy was weakened.
- **F-14** — `apps/api/db/migrations/008_privilege_deletion_and_indexes.sql` creates `account_deletion_jobs.user_id` with ON DELETE SET NULL and only a primary-key index on `id`. The catalog confirmed the missing leading index. Potential cost depends on queue growth. No staging latency regression is asserted.
- **F-02** — `apps/api/scripts/copy-schema-data.ts` uses numeric conversion and maximum-value logic for owned sequences. The two local fixtures had no sequences. Require a dedicated review of nonstandard increments, large values and independent sequences before a copy. See [recovery safeguards](DATABASE_RECOVERY_EVIDENCE.md).

## Controlled release review · 12 December 2026

**Decision — Hold the release.** Local evidence supports packaging the source and web export for review. No distribution build has been accepted. The historical credential and missing external evidence prevent production approval.

| Gate | Current evidence | Owner and remaining decision |
| --- | --- | --- |
| F-01 / F-07 / F-17 | The checkout was clean at `71f0a19`. Git integrity checks passed. Separate scans of 131 tracked files and 544 local objects confirmed the known value only in unreachable blob `56702fbd`. | Security must supply rotation, log review and cleanup evidence. The Git review covers local refs and reflogs. Remote copies remain unknown. |
| F-02 / F-04 / F-11 | A new synthetic backup and restore on a fresh local cluster matched the source data and inventory. The legacy fixture has 17 tables including migration history, 18 validated foreign keys, zero sequences and two referenced files. | The DBA needs the approved sanitized snapshot, role inventory, paired uploads and isolated staging target. No conclusion about hosted roles, sequence recovery or live data follows from this fixture. |
| F-05 / F-08 / F-09 / F-12–F-16 | The connected project inventory did not identify an authorized staging target. No project query was issued. Local API failure injection confirmed a generic 500 and request ID correlation with no test marker in captured logs. | Platform and SRE must approve the origins, workload, recovery objectives and test window, then supply hosted results. SMTP delivery, shared storage, alert routing, logging coverage and peak capacity remain open. |
| F-06 / F-10 / F-18 | The only APK in local Android build outputs verified with an Android debug certificate. No signed release AAB or IPA was provided. ADB listed zero devices and Windows reported no attached iPhone or iPad. | Mobile release and QA need authorized credentials, a builder, approved endpoint configuration and devices. Every physical accessibility result is pending. |

### Limits found during preparation

- **F-17 · Candidate drift.** After the clean intake check, independent edits appeared in the working directory, including `apps/mobile/tsconfig.json`, `.env.example` and `scripts/serve-web.mjs`. The TypeScript edit removed `.expo/types/**/*.ts` and `expo-env.d.ts` from the explicit include list. The release engineer must review and verify any later changes before including them. The package uses the original committed inputs and separate updated reports.
- **F-02 · High for an existing installation.** `apps/api/scripts/copy-schema-data.ts` reads both schemas through the same database connection. It enumerates all base tables except `schema_migrations` and its plan mode reports the source table count only. The plan does not establish compatibility, target emptiness or file integrity. A mixed-use public schema or active writers make this procedure unsafe. Use an isolated restored copy, reconcile its full table inventory and freeze writes. A failed attempt can leave target DDL and upload files. Restart on a fresh destination after preserving evidence.
- **F-05 / F-16 · Open.** `apps/api/src/routes/listings.ts` checks a restricted database query for health. That response cannot establish storage, SMTP or monitoring readiness. `apps/mobile/app.config.js` accepts a syntactically valid synthetic HTTPS origin. Compare configuration and the signed binaries with the owner-approved origins before acceptance. The bundled web export uses same-origin `/api` and needs a verified proxy.

## Scope and decision

The review covers the local release candidate and the evidence available on 12 December. Final checks used a byte-verified Git export, loopback PostgreSQL 15.20 and synthetic records. The export contained only the example environment file. No production credentials were used for testing. No production data, hosted Supabase project, live mail service, deployment target, EAS account, Apple account or Play Console was accessed. No production infrastructure was changed.

Rotation of a historical database credential is unverified. Other mandatory gates include an existing-data rehearsal, hosted role and workflow checks, operational recovery, signed mobile builds and device accessibility. The synthetic migration exercise cannot establish compatibility with an existing installation. Responsible roles and required evidence are listed in [RELEASE.md](RELEASE.md).

| Gate | Status |
| --- | --- |
| Historical credential rotation and access-log review | **Open; owner action required** |
| Existing-data migration strategy | **Implemented and rehearsed on synthetic restore; hosted staging still required** |
| Authenticated account deletion | **Implemented; local API and web tests pass** |
| Privilege separation and RLS | **Implemented and tested locally; hosted grants not verified** |
| Hosted staging workflows, SMTP, durable uploads, monitoring | **Not verified** |
| Android merged release permissions | **Verified locally; no signed artifact** |
| iOS release candidate | **Not built; macOS/Xcode or authorized EAS build required** |
| Automated regression suite | **Passes locally; does not establish production readiness** |

## Findings

### F-01 — Historical database credential remains in an unreachable Git object

**Severity:** High. **Status:** Open; external rotation is unverified.

**Root cause** — An older environment template stored a non-placeholder password in a separate server setting. The blob survives in the local object store. Its presence alone does not establish that it was ever committed, pushed or used.

**Evidence** — `git fsck --unreachable` and a redacted all-object scan reconfirmed blob `56702fbd`. An in-memory comparison found no other copy of that value or its URL encoding in the checked objects and candidate files. The general scanner alone did not flag the unreachable object. Current database test matches are synthetic fixtures. Provider revocation, distribution and access history remain unknown.

**Affected files:** Historical `.env.example` blob `56702fbd`, local `.git/objects`, any remote mirrors, clones, caches, backups, and the provider credential store.

**Recommended remediation:** The service owner must revoke/rotate the password, verify the old value no longer authenticates, review provider access logs, and identify affected copies. After preserving required repository state, remove the specific exposed object from affected clones/caches and rescan refs, reflogs, and objects. Do not garbage-collect unrelated unreachable objects or rewrite shared history without an owner-approved recovery plan.

### F-02 — Existing deployments need a controlled schema/data transition

**Severity:** High for an existing installation. **Status:** Copy tooling implemented; synthetic rehearsal passed; hosted migration remains open.

**Root cause:** Changing `DATABASE_SCHEMA` changes the API search path; PostgreSQL does not move rows between `public` and `findnearpg` automatically.

**Evidence:** A custom-format backup of a synthetic pre-migration `public` database was restored into a fresh disposable database. The current migrations were applied to `findnearpg`, then the guarded copy utility verified all 16 tables by row count, complete row contents and primary identifiers; it checked foreign keys/sequences and two referenced upload files by SHA-256. Source rows remained unchanged. Backup SHA-256: `020B2135497E727C3C600A584031D7D74A2506C27D3952F7661C9F4D841D6E6A`. A script-forwarding defect found during this rehearsal was corrected in the root `db:schema:copy` command.

**Affected files:** `apps/api/src/database-config.ts`, `apps/api/scripts/migrations.ts`, `apps/api/scripts/copy-schema-data.ts`, `apps/api/db/migrations/001_schema.sql`–`010_shared_rate_limits.sql`, root `package.json`, `docs/RELEASE.md`.

**Recommended remediation:** Before any live use, an infrastructure owner must identify the deployed schema/history, take an encrypted backup, restore it into a separate staging target, rehearse the copy and app workflows there, compare data and files, and retain the original schema/storage as the rollback source. Do not switch a live deployment to an empty schema.

### F-03 — Account deletion must remove or anonymize associated data safely

**Severity:** High. **Status:** Implemented locally; hosted behavior and policy review remain open.

**Root cause:** The original application had no authenticated deletion endpoint or user-facing deletion flow.

**Evidence** — Authenticated deletion requires password reauthentication and the exact confirmation phrase. The database operation revokes sessions, removes credentials and contact records, cancels active requests, anonymizes retained receipts and protects the last administrator. A retryable job handles referenced files. The API returns a completion request ID and status. API tests cover tenant and owner data and sessions. A browser test exercises the standalone flow.

**Affected files:** `apps/api/src/account-deletion.ts`, `apps/api/src/routes/auth.ts`, `apps/api/db/migrations/008_privilege_deletion_and_indexes.sql`, `apps/mobile/src/auth.tsx`, `apps/mobile/app/(tabs)/account.tsx`, `apps/mobile/app/account-deletion.tsx`, privacy/retention copy.

**Recommended remediation:** Verify completion, retained receipt semantics, retry behavior, and privacy/store disclosures in authorized staging. Have the policy owner approve any legally required retention period before submission.

### F-04 — Runtime requests need a distinct restricted database login

**Severity:** High. **Status:** Code and local role tests pass; hosted login/grants are unverified.

**Root cause:** The original API used one PostgreSQL pool for privileged maintenance and user-scoped traffic, increasing the impact of a route using the wrong query path.

**Evidence:** The API now separates privileged `DATABASE_URL` access from `APP_DATABASE_URL`; user transactions use the runtime pool and `SET LOCAL ROLE findnearpg_api`. Staging/production configuration rejects identical login names. Migration 009 provisions the runtime role group. The local integration suite verifies role flags and restricted access using a separate test login.

**Affected files:** `apps/api/src/db.ts`, `apps/api/src/config.ts`, `apps/api/src/database-config.ts`, `apps/api/db/migrations/009_runtime_role.sql`, `.env.example`, API routes/tests.

**Recommended remediation:** Provision a dedicated hosted runtime login as a member of `findnearpg_runtime`; verify grants, RLS, schema usage, function ownership/search paths, and denied cases using that actual login in staging. Keep migrations on the separate privileged identity.

### F-05 — Authorized hosted staging has not been prepared or tested

**Severity:** High. **Status:** Open; requires owner-controlled infrastructure.

**Root cause:** The audit has no authorized non-production Supabase project, SMTP provider, durable upload target, ingress, monitoring, or staging credentials.

**Evidence:** All database, auth, role, RLS, deletion, rate-limit, workflow, and migration tests ran locally against synthetic records. There was no hosted TLS handshake, provider-role check, real email, backup restore, ingress/cookie test, or staging owner/tenant/admin journey.

**Affected files:** `apps/api/src/config.ts`, `apps/api/src/database-config.ts`, `apps/api/src/db.ts`, `apps/api/db/prod-ca-2021.crt`, `apps/mobile/app.config.js`, `apps/mobile/eas.json`, `docs/RELEASE.md`.

**Recommended remediation:** The infrastructure owner must provision isolated staging resources and run the release checklist without production data. Record project/schema/build identifiers, TLS and role evidence, email receipts, upload/restore results, monitoring ownership, and a synthetic end-to-end workflow.

### F-06 — Signed Android and iOS release candidates are not verified

**Severity:** High. **Status:** Open; signing and platform evidence require authorized accounts/builders.

**Root cause:** The repository has no linked EAS project or verified signing credentials. The Windows host cannot produce an iOS archive. The generated local Android Gradle template selects its debug signing config for release; EAS injects a credential-backed release config during its build process, so a local Gradle output must not be treated as a distribution candidate. See [Expo's Android build process](https://docs.expo.dev/build-reference/android-builds/) and [EAS setup](https://docs.expo.dev/build/setup/).

**Evidence:** Production-profile Android prebuild and `:app:processReleaseMainManifest` succeeded. The merged manifest has Internet and network-state permissions plus the app's internal dynamic-receiver permission; blocked overlay, biometric, vibration, notification, media, storage, and local-network permissions are absent. The resolved iOS config has bundle ID `in.findnearpg.app`, build number `1`, and a photo-library usage string. iOS prebuild explicitly refused to generate a native project on Windows. No AAB/APK signature, iOS archive, provisioning profile, device release run, or store validation exists. `extra.eas.projectId` is not configured.

**Affected files:** `apps/mobile/app.config.js`, `apps/mobile/app.json`, `apps/mobile/eas.json`, generated Android project, missing authorized EAS/Xcode project and signing credentials.

**Recommended remediation:** Link the approved EAS project, configure preview/production environment variables and protected Android/iOS credentials, create signed internal candidates, inspect signer/manifest/privacy metadata, and test on devices. Use macOS/Xcode or an authorized EAS macOS builder for iOS. Do not distribute a locally generated debug-signed release build.

### F-07 — Credential and backup ignore rules were incomplete

**Severity** — Medium. Ignore rules and the loopback template were verified locally.

**Root cause:** Common environment, mobile signing, private-key, and database-backup filenames were not consistently ignored.

**Evidence:** `.gitignore` now covers environment variants while allowlisting `.env.example`, npm auth, credentials/service-account JSON, signing properties and keystores, private keys, database backup patterns, generated native builds, and test output. `git check-ignore` verified `.env`, `.env.local`, `staging.env`, `backup.sql`, and `db.dump` are ignored, while `.env.example` is not.

**Affected files:** `.gitignore`.

**Recommended remediation:** Keep using ignored secret files and a secret manager; check the index and run a redacted secret scan before commits. Ignore rules do not remove values already present in Git objects.

### F-08 — Password storage needed an explicit work factor and upgrade path

**Severity** — Medium. Local authentication and upgrade checks passed. Capacity approval remains open.

**Root cause:** The earlier scrypt parameters relied on Node defaults and provided no explicit policy for legacy hashes.

**Evidence** — The parser previously coerced numbers and ignored trailing fields. It now accepts exact legacy scrypt and canonical v2 encodings only. The v2 cost is fixed at `N=16384, r=8, p=5` with a 64 MiB memory limit. Tests reject unknown versions, altered costs, numeric aliases, invalid hex, wrong lengths and extra fields. A wrong password leaves the legacy hash unchanged. Successful verification replaces it once and the next login reuses v2. Missing accounts also incur derivation work. [Delivery measurements](DELIVERY.md) cover local HTTP sign-ins at concurrency 1, 4 and 10. See the [OWASP scrypt guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

**Affected files** — `apps/api/src/auth.ts`, `apps/api/src/routes/auth.ts`, `apps/api/test/auth-password.test.ts`, `apps/api/test/api.test.ts`.

**Next step** — API security and SRE must confirm expected peak load, legacy share and acceptable response times, then rerun against representative staging resources. The repository specifies no capacity target.

### F-09 — SMTP transport security is configured but live delivery is unverified

**Severity:** Medium. **Status:** Secure defaults implemented; staging mail test open.

**Root cause:** The earlier transport did not explicitly require verified TLS for every SMTP connection.

**Evidence:** Nodemailer now requires TLS, validates certificates, and enforces TLS 1.2 minimum; unit tests assert the transport options. No real SMTP provider was used.

**Affected files:** `apps/api/src/mailer.ts`, `apps/api/test/mailer.test.ts`, `apps/api/src/config.ts`.

**Recommended remediation:** In staging, verify successful OTP delivery plus timeout, rejection, retry, rate-limit, and certificate-failure behavior using a non-production sender.

### F-10 — Accessibility labels needed to include their visible text

**Severity:** Medium. **Status:** Web code checks pass; native assistive-technology checks remain open.

**Root cause:** A shared account row supplied a narrower accessibility label than the visible action text.

**Evidence** — Browser checks cover axe on discovery, search, sign-in and account screens, keyboard search, forward and reverse tab order in sign-in and selected actions at double text size for each role. Responsive checks cover 320, 390, 768, 932 landscape and 1440 px. ADB listed no device. No physical iOS test session was available. Native screen reader speech, keyboard order and system text scaling remain untested for all three roles.

**Affected files:** `apps/mobile/src/ui.tsx`, `apps/mobile/app/(tabs)/account.tsx`, `e2e/product.spec.ts`.

**Recommended remediation:** Test owner, tenant, and admin flows with VoiceOver and TalkBack, keyboard navigation, focus order, and large text on physical devices before store approval.

### F-11 — Runtime roles must not read other users' email addresses

**Severity:** Medium. **Status:** Restricted locally; hosted grant verification open.

**Root cause:** The application role previously had broader column-level access to user emails than booking and admin flows required.

**Evidence:** Migration 008 revokes runtime email-column reads and adds `fn_visible_user_email(uuid)`, which returns an address only for self or an administrator. Admin queue reads use the guarded function; owner booking history uses a redacted former-tenant label. API tests verify denied direct reads and allowed self/admin cases.

**Affected files:** `apps/api/db/migrations/008_privilege_deletion_and_indexes.sql`, `apps/api/src/routes/admin.ts`, `apps/api/src/routes/owner.ts`, `apps/api/src/sql.ts`, `apps/api/test/api.test.ts`.

**Recommended remediation:** Apply and verify grants/policies against hosted staging roles, including a direct denied query as the actual runtime login.

### F-12 — Rate limiting must work across processes and restarts

**Severity:** Medium. **Status:** Shared-store code tested locally; hosted/load verification open.

**Root cause** — The original counters lived in each API process. During verification the first shared store also read the wrong field for route metadata, unintentionally merging separate route budgets. The corrected store reads `routeInfo` and explicitly groups the authentication endpoints.

**Evidence** — Two processes shared a PostgreSQL store. Two authentication operations followed by 61 simultaneous OTP requests consumed exactly 60 local slots and returned three HTTP 429 responses. A restart retained the limit. With only the storage table unavailable the API returned generic HTTP 500, then 429 after restoration. Integration tests verified 64 distinct consecutive increments, separate route budgets, explicit grouping and bounded cleanup of 5,002 expired rows including a locked row. The hosted limit of 12 auth requests per minute and proxy identity remain unverified.

**Affected files** — `apps/api/src/rate-limit-store.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/db/migrations/010_shared_rate_limits.sql`, `apps/api/test/api.test.ts`.

**Next step** — SRE and the database owner must measure lock waits, pool saturation and expired-row buildup under sustained staging load. Test restarts, timeouts and recovery behind the real staging proxy, including users behind a shared IP.

### F-13 — Upload durability depends on external storage provisioning

**Severity** — Medium. Local recovery and quarantine checks passed. Hosted durability remains open.

**Root cause:** Uploads are filesystem-backed and can disappear or diverge across ephemeral or separate API instances.

**Evidence** — Two local API processes read the same protected upload. Its SHA-256 matched after restart and after switching to a backup copy. Photo deletion removed the active file and left the snapshot intact. A stray file survived restart. The new offline command quarantines eligible old files after plan confirmation. Tests protect live photos, owner documents, pending jobs, new files and unexpected names. The normal photo route can still leave files behind when unlink fails. `UPLOAD_STORAGE_DURABLE=true` records an operator assertion only.

**Affected files** — `apps/api/src/config.ts`, `apps/api/src/routes/owner.ts`, `apps/api/src/account-deletion.ts`, `apps/api/scripts/reconcile-uploads.ts`, `apps/api/test/api.test.ts`.

**Next step** — Storage operations must test independent hosts, storage loss, backup recovery and deletion replay. Privacy and operations must define retention, review and reconciliation schedules. Quarantine retains the bytes. No automatic purge runs.

### F-14 — Foreign keys need supporting indexes

**Severity** — Low. Local plans and write overhead measured. Staging scale is unconfirmed.

**Root cause:** Several foreign keys could require scans during joins, deletes, or moderation updates as data grows.

**Evidence** — Migration 008 added six foreign-key indexes. All six selective equality probes used bitmap index scans on synthetic data. With the extra index, median time to insert 10,000 rows into each temporary table rose by 24–61%. See [DELIVERY.md](DELIVERY.md) for sample sizes, methodology and individual results. The test omits normal WAL, foreign-key triggers, sustained concurrent writes and hosted latency.

**Affected files:** `apps/api/db/migrations/008_privilege_deletion_and_indexes.sql`, `apps/api/test/schema-migrations.test.ts`.

**Next step** — The database owner must establish representative table sizes and skew, then compare real API plans, migration locks and sustained read/write costs in staging.

### F-15 — Admin queues needed complete pagination

**Severity:** Medium. **Status:** Fixed locally and regression-tested.

**Root cause:** Queues capped results, omitted continuation data, and JavaScript timestamp conversion lost PostgreSQL microsecond precision.

**Evidence:** Owner verification, pending listings, admin listings, and support queues now return stable cursors; support includes a status filter. A 101-row regression test exposed both omitted response cursors and timestamp truncation. The route preserves full database timestamp precision; all API tests pass.

**Affected files:** `apps/api/src/routes/admin.ts`, `apps/mobile/app/admin/index.tsx`, `apps/mobile/src/api.ts`, `apps/api/test/api.test.ts`.

**Recommended remediation:** Retain cursor ordering and regression tests when changing queue queries. Verify operator paging behavior with staging data and pagination load.

### F-16 — Operational observability and support ownership are external release gates

**Severity:** Medium. **Status:** Code redaction improved; production operations unverified.

**Root cause:** Local logs and an admin inbox alone do not provide alerting, backup monitoring, or a staffed user-response path.

**Evidence:** API request IDs are generated and returned; raw database/rate-limit/deletion-worker errors and request URLs are no longer logged. Support receipts describe manual team follow-up. No production log sink, metrics, alert rules, backup alarms, escalation owner, or response target was tested. Push and automatic support email remain unimplemented.

**Affected files:** `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/http.ts`, `apps/api/src/routes/public.ts`, `apps/mobile/src/notifications.tsx`, `docs/RELEASE.md`.

**Recommended remediation:** Configure redacted logs, health/error/pool/storage/mail/backup alerts, assign an on-call and support queue owner, and keep product claims limited to inbox-only notifications until push/email delivery exists.

### F-17 — Reproducible verification and toolchain support

**Severity** — Low for toolchain drift. Local verification does not confer release approval.

**Root cause** — Earlier results referred to a mutable working copy. The old linter was deprecated. The test runtime connection could inherit the normal application login even when the reset target was local.

**Evidence** — Both test connections now require explicit, distinct logins for the same loopback test database without URL overrides. The preview builder strips both sets of database variables. Git export with automatic CRLF conversion disabled preserved exact file contents. [DELIVERY.md](DELIVERY.md) records the commit, lockfile hash, clean installation, lint, type checks, audit, regression runs, web export and scan coverage. F-01 remains open despite the clean candidate scan.

**Affected files** — `package.json`, `package-lock.json`, `eslint.config.mjs`, `README.md`, `.env.example`, `apps/api/test/setup-env.ts`, `scripts/serve-web.mjs`, `e2e/product.spec.ts`.

**Recommended remediation:** Keep the lockfile committed with code changes and rerun the documented clean-install checks on each release candidate.

### F-18 — Android release manifest contained unnecessary permissions

**Severity:** Medium. **Status:** Fixed and verified in the merged release manifest.

**Root cause:** Expo/native dependencies could contribute permissions not needed by the in-app inbox or photo-picker workflow.

**Evidence:** Production/preview config blocks overlay, local-network, vibration, biometric, legacy storage, notifications, and broad media permissions. Gradle `:app:processReleaseMainManifest` succeeded. Its merged manifest contains only Internet, network-state, and the app-defined dynamic-receiver permission; the forbidden set count is zero.

**Affected files:** `apps/mobile/app.config.js`, `apps/mobile/app.json`, generated release manifest (temporary build output).

**Recommended remediation:** Reinspect the merged manifest after dependency or config changes and verify the signed candidate's embedded manifest before store submission.

## Other verified platform note

The release-manifest build completed with Gradle/Android plugin deprecation warnings, including APIs incompatible with a future Gradle 10 upgrade. They did not fail the current build. Track compatible Expo/React Native plugin upgrades and rerun the native build before adopting Gradle 10.

## Overall release decision

F-01 through F-06 still need external evidence. Native accessibility, operational readiness, capacity and hosted recovery also remain open. No outstanding risk has been accepted on the owner's behalf. **NOT READY FOR PRODUCTION** until the mandatory gates in [RELEASE.md](RELEASE.md) have independent evidence.
