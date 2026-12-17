# FindNearPG release and rollback gates

## Current D1 backend

Status reviewed 17 December 2026.

The renter, owner and administrator websites use the Fastify API Worker with a Cloudflare D1 binding. Local API development and tests use SQLite. The previous hosted Supabase project is retained but disconnected; there is no replication or automatic failover between the databases.

To initialize a reviewed, empty D1 target, inspect the account and database first, then apply the schema with the Cloudflare CLI:

```powershell
cf d1 list
cf d1 migrations apply <database-uuid> --dir apps/api/db/d1
cf d1 query <database-uuid> --sql "SELECT COUNT(*) AS users FROM app_users; SELECT COUNT(*) AS listings FROM properties; SELECT COUNT(*) AS plans FROM plan_definitions;"
```

The current schema contains 20 application tables, 15 triggers and three non-purchasable plan definitions. Initialization does not transfer Supabase data. A fresh target has no users, administrator accounts, listings or bookings and cannot replace a live API until an independently approved first-admin and listing setup exists. Do not deploy this fresh database to the live websites without that preparation and a reviewed cutover/rollback window. The Cloudflare workflow does not apply schema migrations or deploy unless manually dispatched and approved.

The D1 schema digest is checked at API startup. Reapply the same migration only through the migration ledger; add reviewed, numbered SQL files for future schema changes. Keep Supabase project recovery credentials outside the website and Worker environments.

## Phase 5 release hold · 12 December 2026

**NOT READY FOR PRODUCTION.** Neither [security record A](operations/phase5-security-administrator.md) nor [staging record B](operations/phase5-infrastructure-owner.md) has a supplied signature or approval reference. No target, permitted action, time window or load limit has been accepted. The [owner handoff](PHASE5_OWNER_HANDOFF.md) is the next local action for candidate `6f10a8e24b32`.

1. Review signed records independently. Reject unsigned worksheets, unverifiable owners, ambiguous scopes and expired windows. Preserve a signed decision and non-secret evidence reference for each. Keep F-01 blocked without independent revocation and rejection evidence.
2. Once authorized, verify the staging allowlist and exclusion of production before connection. Start with read-only identity, endpoint, TLS, schema, role and resource inventory. Any unexpected result stops affected work. Record owner, evidence and UTC time before seeking a corrective decision.
3. Only under explicit restore scope, verify both SHA-256 digests and the shared checkpoint. Validate the restored copy, review the schema-copy plan and obtain a separate decision on the actual plan digest before applying. Reconcile data, uploads, new writes and erasures, then rehearse reversal.
4. Follow the [database gate](DATABASE_SECURITY_ENFORCEMENT.md) with traffic held. Require `npm run --silent db:security:verify -- --json` and `npm run --silent db:security:monitor -- --json` in the approved reader contexts. Block on missing, stale or failed results, profile mismatch or unauthorized grants. Require separate approval for any permission change and recheck in fresh sessions.
5. Require hosted API and service journeys, DBA review of 011, load and recovery within approved limits, signed physical builds, accessibility records and operational sign-off. Stop at any exceeded threshold. Each action remains subject to signed scope. No production approval is part of this exercise.

None of the hosted steps above ran in Phase 5.

## Phase 4 mandatory database gate · 12 December 2026

**NOT READY FOR PRODUCTION.** Candidate `6f10a8e24b32` is local evidence only. No provider access, hosted job, release or deployment has been authorized.

1. Obtain the [security evidence](CREDENTIAL_REMEDIATION.md) and signed [staging scope](STAGING_INVENTORY.md). Verify target, artifacts and backups. Keep traffic disabled.
2. Follow the [enforcement sequence](DATABASE_SECURITY_ENFORCEMENT.md). After the reviewed migrations, verify the ledger separately and require a protected independent reader job running `npm run --silent db:security:verify -- --json`. Require exit 0 and a fresh matching profile with zero findings. A failure, missing signal or unknown target stops promotion.
3. Require both private-schema SQL reviews, gated API startup, `/api/health` and approved tenant, owner and administrator acceptance. No approval follows from an API health response alone. Block traffic on unresolved drift and use the [reviewed correction process](DATABASE_SECURITY_CONTROL_MATRIX.md) with a validated reversal plan. Never relax a gate to restore availability.
4. Bind the verifier result to this source and the authorized target. Require a demonstrated failed promotion, monitoring heartbeat and alert recovery. The [one-shot monitor](DATABASE_SECURITY_MONITORING.md) is available locally. Hosted activation and integration remain pending.
5. Retain 011 for representative staging measurements and DBA approval. Require all previous migration, recovery, native, accessibility, operational and security gates and independent release approval. Do not deploy automatically.

The following historical steps remain evidence of previous runs. Phase 4 adds mandatory checks to them.

## Historical release record

## Phase 3 acceptance sequence · 12 December 2026

**NOT READY FOR PRODUCTION.** The [Phase 3 package](DELIVERY.md) verifies the unchanged Phase 2 source. It does not authorize a commit, hosted connection, migration, cloud build or deployment. The local application suites, browser accessibility automation and production web export passed. The [four startup detection gaps](DATABASE_RECOVERY_EVIDENCE.md) require an independent release check.

1. Security must supply dated provider-side rotation, rejection, access-log and affected-copy records under the [credential procedure](CREDENTIAL_REMEDIATION.md). Retain restricted recovery evidence and preserve local edits before any authorized cleanup. Never use a Git object as a login source.
2. The infrastructure owner must supply a signed non-secret [staging record](STAGING_INVENTORY.md), exact isolated target, sanitized backup and matching upload digests, permitted operations and accountable staff. A project label, form or archive alone is insufficient.
3. After scoped approval and independent target verification, the DBA reviews migration history, role and consumer ACLs. The manual TEMP procedure must remain separate from automatic migrations. Check the fingerprint, preserve legitimate explicit grants and verify fresh sessions after any change. Apply the documented transactional rollback if validation fails. Stop when a target, ledger, permission or approval is ambiguous.
4. In the authorized private-schema copy run both [runtime inventory](operations/runtime-inventory.sql) and [access regression](operations/phase3-access-regression.sql) with protected connection settings, `psql -X -w`, and independently reviewed `expected_db`, `runtime_login` and `migration_login`. Require zero unexpected roles or grants, valid trusted definer paths, verified provider-role restrictions and actual role journeys. Check the return code. The supplemental test is version-specific. Repeat after ACL, role or policy changes. A startup health response alone misses demonstrated drift.
5. Approve the migration plan separately. Migration 011 supports linked rows and imposes a measurable write cost. Review the [DBA recommendation](LOAD_TEST_EVIDENCE.md). Establish a write pause, abort authority and rollback state. Reconcile identifiers, all new writes, upload hashes and erasures before allowing recovered reads. No production rollback is authorized.
6. Retain the prior gates for hosted identity, delivery, proxy, storage, shared rate limiting, capacity, recovery, signed Android and iOS builds, physical accessibility, privacy, production monitoring and support. The release owner must reconcile all evidence, approve a reviewed revision and sign the decision. Rerun verification on any different source digest. A production operation requires distinct explicit authority.

## Earlier Phase 2 runbook

## Phase 2 release hold · 12 December 2026

**NOT READY FOR PRODUCTION.** Local source digest `8b66a875e64ec6c15a956fe916ff12d678ffe860c74647b95920f4184ca3273d` is proposed only. No commit, deployment, cloud build, submission or hosted access is authorized. The requester explicitly confirmed there is no new authorization.

1. Security and provider administrators must supply independent [F-01 incident evidence](CREDENTIAL_REMEDIATION.md). The infrastructure owner must complete [the 19-item staging handoff](STAGING_INVENTORY.md) using only non-secret references.
2. Once authorized, verify identity and both backup checksums before restoration or connection. Obtain separate approvals for the isolated restore, inventory, directional confirmation, plan-only copy and any application. The plan cannot validate an absent source. Inspect the restored copy first. Hold until actual table, key, file, sequence and rollback evidence is reviewed.
3. The DBA must review the [F-04 ACL procedure](DATABASE_RECOVERY_EVIDENCE.md) before attempting candidate startup. The app now rejects overprivileged explicit runtime logins. The existing local single-login fallback is unchanged. Never automate a PUBLIC privilege change in the migration runner.
4. Migration 011 will run with the normal migration set for this candidate, including during a schema-copy apply. Obtain the DBA's explicit index and write-pause decision first. The [measured overhead](LOAD_TEST_EVIDENCE.md) is local. If declined, assemble and verify another revision. Do not silently omit a migration from a tested package.
5. Use the remaining gates below for hosted workflows, signed devices, operational acceptance and independent approval. No load without an approved window and numeric limits. Bind every result to the actual candidate and artifact digests. No commit until explicitly authorized.

## Prior baseline procedures

## Decision path for the pinned candidate · 12 December 2026

**[NOT READY FOR PRODUCTION](FINAL_RELEASE_DECISION.md)**. This sequence supersedes any older suggestion to proceed from a local pass alone. Each authority is scoped to its own step. No approval to deploy, publish or submit exists.

1. **Security lead and provider administrator** complete the [incident checklist](CREDENTIAL_REMEDIATION.md). Attach independent revocation, affected-copy and investigation evidence before accepting the candidate.
2. **Infrastructure and data owners** sign the [staging inventory](STAGING_INVENTORY.md). Use the supplemental non-secret worksheet and verify project isolation, data sanitization, paired snapshot digests and restore authority. Never use a production fallback.
3. **DBA and storage owner** carry out the [recovery procedure and access matrix](DATABASE_RECOVERY_EVIDENCE.md). Review inventory before plan-only authorization. The existing utility requires the directional confirmation even for the plan. Clear it immediately afterward. Obtain separate apply approval. Prove rollback, grants, row and upload integrity and treatment of new writes. Any deviation stops the rehearsal.
4. **API, mail and storage owners** verify the approved staging origins, trusted proxy and cookies, restricted roles, delivery and reset, deletion replay, cross-host uploads, log redaction and rate limits through failure and restart. Record synthetic data only.
5. **SRE and independent QA** approve the [numeric budgets and fault window](LOAD_TEST_EVIDENCE.md) before generating traffic. Terminate on the first breach. Require capacity and recovery evidence, including all acknowledgments and missing-write analysis.
6. **Mobile release and accessibility QA** obtain [build and signing authority](MOBILE_RELEASE_EVIDENCE.md). Verify each artifact and execute the [physical matrix](ACCESSIBILITY_TEST_RESULTS.md). Reject debug signers and unapproved endpoints. No app-store submission.
7. **Operations, privacy and support** supply [monitoring and escalation evidence](PRODUCTION_OPERATIONS_CHECKLIST.md). Document alert delivery and recovery, escalation coverage, rollback authority and deletion handling. Verify production controls only under separate explicit authorization.
8. **Independent release reviewer** reconciles [all finding dispositions](AUDIT.md), [exact source and checksums](DELIVERY.md), signed artifact hashes, scope and evidence dates. Review the six prior pending edits and the new evidence independently. Reverify any changed candidate. Require explicit risk disposition and all mandatory gates before a new decision. A release decision is separate from deployment authority.

The supplemental `operations/runtime-inventory.sql` is read-only and must be run only on a verified isolated copy. It checks configured database and role names but cannot authenticate project identity. Review the results manually, including provider-role presence, effective TEMP and CREATE, grants and definer paths. An empty provider-role inventory is inconclusive.

**Current disposition: NOT READY FOR PRODUCTION.** This checklist records evidence that an authorized release owner must collect. It does not authorize production changes or automatic deployment.

The [local verification report](DELIVERY.md) is tied to candidate `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` and lockfile SHA-256 `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59`. This is a local engineering checkpoint. No external approval or risk acceptance is recorded.

**Current authorization** — Local packaging and isolated checks only. The package includes `operations/owner-inputs.json`. Copy it into the restricted review record and fill in approved non-secret references there. Blank project and backup IDs, origins, load limits, test windows and recovery budgets remain pending. A connected account, default project or reachable host does not establish authorization.

Build from an isolated checkout of the approved revision. Separate working-copy changes observed during packaging have not been included or verified. Preserve the working directory for review. Do not reset it to reproduce the candidate.

## Who must supply the remaining evidence

These are responsible roles. Named assignees and independent reviewers have not been supplied.

| Findings | Responsible role | Evidence still required |
| --- | --- | --- |
| F-01, F-07 | Provider administrator and security lead | Rotation, old credential rejection, log investigation, affected-copy inventory, cleanup and rescan |
| F-02, F-04, F-11 | Database administrator | Sanitized existing-data rehearsal, restore and rollback, grants, TLS, RLS and denied reads using hosted logins |
| F-03 | API and privacy owners | Hosted deletion, retry and revocation evidence, retained receipts and backup retention approval |
| F-05, F-09, F-16 | Platform, mail and support leads | Isolated staging journeys, real staging SMTP, ingress, monitoring, alerts and named responders |
| F-06, F-18 | Mobile release owner | Signed AAB and iOS archive, signer and embedded metadata verification, device installation and launch |
| F-08 | API security and SRE | Peak load and latency budget, sustained sign-ins and upgrades on staging |
| F-10 | Mobile QA and accessibility reviewer | Physical device matrix below, defect retest and reviewer sign-off |
| F-12 | SRE and database administrator | Hosted contention, restart, cleanup, proxy identity and failure recovery measurements |
| F-13 | Storage operations and privacy owner | Cross-host durability, restoration, failover, orphan and deletion reconciliation, backup retention |
| F-14, F-15 | Database and admin product owners | Representative plans and write costs, complete queue traversal under realistic load |
| F-17 | Release engineer and independent reviewer | Verify source identity, clean checkout, reproducible checks and approval of the precise candidate and artifacts |

## 1. Rotate and investigate the historical credential

All provider steps remain pending. The security lead and provider administrator should use the restricted incident record for [F-01](AUDIT.md#f-01--historical-database-credential-remains-in-an-unreachable-git-object).

- [ ] Confirm the affected project and login from owner records. Inventory direct and pooled connections, workers, migration jobs, backup agents and CI consumers. Preserve the exposure timeline and relevant logs. Do not extract the value from Git for a login test.
- [ ] Obtain change authority and assign a rotation operator and reviewer. Use the [provider's database password procedure](https://supabase.com/kb/troubleshooting/how-do-i-reset-my-supabase-database-password-oTs5sB) for the affected identity. Generate the replacement in the secret manager. Record the new version reference, provider event and UTC timestamp only.
- [ ] Update affected consumers in the approved environment, drain old pools, investigate existing sessions and establish fresh connections under the intended privileges. If recovery is needed, use a new protected version and the previous application configuration. Never restore the exposed password.
- [ ] Obtain a redacted provider record or an authorized operator's controlled check showing the old version no longer works on relevant connection paths. Independently verify the replacement connects with the expected login, TLS and grants. Keep connection strings, screenshots containing secrets and raw request bodies out of this package.
- [ ] Review available authentication and access logs from the earliest possible exposure through rotation. Document gaps in retention, unusual sources, unexpected reads or privilege changes and incident escalation. Account for forks, clones, mirrors, caches, backups and build logs.
- [ ] Preserve unrelated Git work. Remediate affected copies under an approved recovery plan and repeat redacted scans of tracked files, staged changes, refs, reflogs and **all** objects. Record coverage, remaining object IDs, reviewer and approval. No shared history rewrite or bulk prune is part of this handoff.

## 2. Identify and rehearse the existing database migration

Do this only on an authorized, isolated staging clone. The local rehearsal passed with synthetic data; the live schema and migration history remain unknown.

1. Match the approved staging project, cluster, database, schema, snapshot and upload set with the owner record. Isolate the environment from real mail, production storage and live traffic. Sanitize personal data and remove usable sessions, OTPs, credentials and sensitive files before granting rehearsal access. Preserve identifier mappings, relationships and representative distributions. Pause writers and background jobs for consistent comparisons.
2. Record database and tool versions, extensions, roles, grants, object ownership, schema history and file roots. Keep the encrypted database backup, role definitions without passwords, matched file snapshot, deletion ledger and integrity manifest together. [Supabase database backups](https://supabase.com/docs/guides/platform/backups) exclude storage bytes and custom role passwords. FindNearPG also uses a separate filesystem. Provision new staging-only logins.
3. Inspect the trusted backup with `pg_restore --list`. Verify digests against the approved manifest before restoration. For an app-only custom archive, provision an empty disposable database and required roles, then use [pg_restore](https://www.postgresql.org/docs/15/app-pgrestore.html) with `--exit-on-error --single-transaction` and the approved target. Use protected connection settings. Preserve ownership and ACL semantics or explicitly map and retest them. Use [Supabase's restore workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) for managed project backups. Restore files separately and compare hashes. Never use an in-place clean or reset.
4. On the restored staging copy, use the package's `operations/inventory.sql` with `psql -X -w -v expected_db=APPROVED_DB_NAME -v app_schema=public -f operations/inventory.sql`, substituting reviewed inputs and a protected staging connection. This runs read-only counts. It guards the database name, which alone cannot distinguish projects. Independently verify the project and TLS peer. Check the migration file list against the deployed record. Inspect unrelated tables, cross-schema dependencies, definer functions, policies and sequences. Stop on unexplained differences or missing access.
5. Decide whether the app should keep its schema. Only for an approved schema move, place the restored source and empty destination **inside the same isolated staging database**. The copy tool enumerates every source base table except migration history. Do not use it on a mixed-use schema. Configure `APP_ENV=staging`, the maintenance and restricted logins, distinct `SOURCE_UPLOAD_DIR` and `TARGET_UPLOAD_DIR`, `DATABASE_SCHEMA=findnearpg` and `DATABASE_SCHEMA_COPY_CONFIRM=public->findnearpg`. Review the following commands separately.

   ```sh
   npm run db:schema:copy -- --from=public --to=findnearpg
   npm run db:schema:copy -- --from=public --to=findnearpg --apply
   ```

   The first invocation only counts source tables. Validate target emptiness, schema compatibility and file availability independently. Run the second command only after backup review and explicit staging authorization. The apply path checks table and column compatibility, destination contents, upload paths and hashes. Migrations and file operations can survive a later row-copy rollback.
6. Repeat the inventory with `app_schema=findnearpg`. Reconcile source and destination counts, row content, primary identifiers, foreign keys, sequences and every referenced upload hash. Explain added migration tables. Compare deletion jobs and the separate deletion ledger before serving restored files. Exercise tenant, owner and administrator workflows, including denied cases. Record recovery time and recovered timestamp against the approved objectives.
7. Rehearse a switch back to the preserved source and its matching upload set within staging. For a failed copy, retain evidence and use a fresh target for retry. Never run test reset or seed commands against a shared database.

**Rollback:** before cutover, restore the encrypted backup into another empty target and rehearse recovery. If the destination has not accepted writes, point the previous application version back to the preserved source schema/storage after confirming health. If writes occurred, reconcile them first; do not overwrite newer rows with a stale restore. No source schema or production data was modified in this audit.

## 3. Provision database roles and verify RLS

- Apply the reviewed migrations to staging using the separate migration/admin login.
- Provision a dedicated runtime login as a member of `findnearpg_runtime`, use it only in `APP_DATABASE_URL`/`APP_DATABASE_PASSWORD`, and keep it distinct from `DATABASE_URL`/`SUPABASE_DB_PASSWORD`.
- Set the explicit staging `DATABASE_SCHEMA`. Verify that runtime is not superuser, owner, `BYPASSRLS`, `CREATEROLE`, or `CREATEDB`; it must not create objects in the app schema.
- Execute both permitted and denied role tests: public listing search, tenant and owner row boundaries, admin-only operations, direct email-column reads, guarded email function, rate-limit store functions, deletion functions, and file paths.
- Confirm Supabase TLS certificate validation and connection identity against the staging endpoint. A local role test or bundled CA file is not hosted evidence.

**Gate evidence:** schema/migration inventory, redacted login identities, role membership and grants, denied-query results, TLS handshake/certificate details, and API health from staging.

## 4. Configure isolated staging services

Use a dedicated project/database, API origin, upload target, sender, and synthetic accounts. Do not use production data or credentials.

Set `APP_ENV` explicitly in the service environment. When set to `staging` or `production`, both the API and the web server skip development dotenv files. Supply all required settings through the service environment or its secret manager. For staging, verify the following settings against `apps/api/src/config.ts`.

- `APP_ENV=staging` and a unique random `AUTH_SECRET` of at least 32 characters.
- `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, `APP_DATABASE_URL`, `APP_DATABASE_PASSWORD`, and explicit `DATABASE_SCHEMA` using the separated logins above.
- Exact HTTPS `PUBLIC_API_URL`, HTTPS `CORS_ORIGINS`, and `TRUST_PROXY` entries for the actual ingress only. The ingress must overwrite forwarded headers and block direct bypass.
- Gmail `EMAIL_USER` and `EMAIL_PASSWORD` (Google App Password), or a TLS-authenticated `SMTP_URL` and verified `MAIL_FROM`. Test success, certificate failure, provider rejection, timeout, rate limit, and retry behavior.
- Absolute `UPLOAD_DIR` and `UPLOAD_STORAGE_DURABLE=true` only after the persistent shared mount/object store is provisioned and restore-tested.

Never place server secrets in `EXPO_PUBLIC_*` or a mobile bundle. For mobile builds, expose only the public HTTPS API origin and a non-secret app environment value.

## 5. Exercise staging workflows and operations

Using newly created synthetic accounts, verify:

1. Signup, OTP verification, sign-in/out, recovery, session revocation, rate limits, and role changes denied to non-admins.
2. Owner verification, evidence upload, listing creation/edit/moderation, status transitions, and deletion behavior.
3. Tenant search/filter, shortlist, visit request, duplicate and concurrent booking behavior, completion, review, and retained history.
4. Admin moderation, status filtering, queue pagination beyond 100 rows, support open/close, and guarded email visibility.
5. Account deletion reauthentication/confirmation, session revocation, file cleanup/retry, retained receipt anonymization, and completion status.
6. Same-origin web routing, cookie flags, HTTPS, CORS, ingress headers, error behavior, upload access, backup/restore, multi-instance rate limits, and SMTP delivery.
7. Redacted request-ID logs, metrics/alerts for API/database/storage/SMTP/backups, incident escalation, and a named support queue owner/response target.

Local browser tests and the in-app inbox do not prove live email delivery, native accessibility, durable storage, on-call response, or hosted recovery. Push delivery and automatic support email are not implemented; do not advertise them.

### Staging performance and recovery checks

**Pending owner approval.** Record workload and recovery targets in the owner form before starting. Use synthetic accounts and scoped staging resources. Disable delivery to real recipients. Set an operator, an observer, an abort mechanism, allowed failure modes, stop thresholds and a rollback owner. Preserve case IDs, timestamps and aggregate metrics without request payloads.

| Phase | Action and evidence |
| --- | --- |
| Baseline | Confirm environment identity, code and lock hashes, replica count, pool limits, data volume, storage path and an idle metrics sample. Validate alarms through a staging-only route to an authorized test destination. |
| Ramp and hold | Start with a functional smoke check. Increase traffic only to the approved ceiling. Hold the approved duration and journey mix. Track successes, expected throttles, unexpected 4xx and 5xx, p50/p95/p99 by route, queueing, CPU, memory, lock waits, connection saturation and storage latency. |
| Recovery | Inject only authorized failures, one at a time, on isolated targets. Exercise API restart, database interruption, volume failover and SMTP rejection. Verify alert delivery and clearance, session isolation, rate limits, upload hashes and absence of duplicate bookings or missing acknowledged writes. |
| Stop and compare | Stop immediately on an unexpected destination, data exposure, loss of monitoring, an integrity mismatch or an agreed abort threshold. Restore service, reconcile records, measure recovery time and lost writes, and record an independent pass or fail against each approved budget. |

1. **Authentication** — Record peak concurrent users, sign-in arrival rate, legacy share, CPU and memory limits, pool sizes and the agreed latency and error budgets. Measure successful and failed logins plus first and repeat legacy sign-ins. Capture p50, p95, p99, throughput, saturation and failures over a sustained run. Verify upgrades only follow successful authentication. The local samples at 1, 4 and 10 are exploratory.
2. **Rate limits** — Use two replicas sharing a staging secret and store. Verify the 12-per-minute auth budget across signup, OTP, sign-in and recovery, independent routes, trusted client identity, expiry and rolling restart. Record latency, lock waits, deadlocks, pool use, cleanup backlog and recovery time. Simulate store unavailability only in an isolated test fixture. Confirm requests fail closed, responses stay generic and previously exhausted limits survive recovery.
3. **Uploads** — Write on host A, read on B with authorized and unauthorized accounts, restart or replace A, and compare file hashes. Restore a coordinated encrypted database and file snapshot to an independent host. Reconcile pending and completed deletions before serving restored content. Test volume loss and failback. Record actual data loss and recovery time against agreed objectives.
4. **Database** — Record table sizes, skew and expected read/write mix from authorized staging. Compare identical snapshots before and after migration 008. Use `EXPLAIN (ANALYZE, BUFFERS)` for the six lookups in [DELIVERY.md](DELIVERY.md) plus actual listing, booking, admin and deletion queries. Measure migration blocking, WAL, index growth, p95 and throughput. Use disposable copies for write trials. Verify cursor traversal under concurrent updates.

### Offline upload reconciliation

Use only an isolated local or authorized staging copy with writers and deletion workers paused. Verify the database, schema and upload root belong together. Back up both and check that no other installation shares this root. Use the maintenance login with complete visibility. From the repository root, preview with `npm --workspace @findnearpg/api exec -- tsx scripts/reconcile-uploads.ts`.

The preview returns a count and plan digest. Review the storage inventory against `property_photos`, `owner_documents` and pending `account_deletion_jobs` before applying. The command only considers ordinary UUID-named images in UUID directories older than 24 hours. The delay protects recent writes and does not define retention. To quarantine the same set, append `--quarantine=<reviewed-plan-digest>` to the preview command. Production mode is disabled.

Check the returned `.quarantine-*` folder, verify file hashes and rerun the preview. A stopped run can leave a partial quarantine because filesystem moves do not roll back with SQL. For recovery, inspect all such folders and restore reviewed files to their original relative paths without overwriting existing files. Keep restricted access and apply the approved retention policy to snapshots and quarantine. No periodic sweep or permanent purge is configured.

## 6. Build and verify signed mobile candidates

Work from the reviewed source in a clean build checkout. Check actual project ownership, build profile and destination before starting a job. Record an immutable build reference, source and lock hashes, public API origin, version, signer fingerprint and artifact SHA-256. If linking EAS changes tracked configuration, review and verify that new commit first. Do not enable submission or publishing. The package contains no signing material.

Keep each app's identifier consistent across its distribution tracks. The example commands below select the renter profiles. For Owner choose the corresponding profile in the table. Verify both identities against the approved signing records.

| App | Android package and iOS bundle ID | Internal preview | Play and App Store | Direct Android download |
| --- | --- | --- | --- | --- |
| FindNearPG | `in.findnearpg.app` | `preview` | `production` | `production-apk` |
| FindNearPG Owner | `in.findnearpg.owner` | `preview-owner` | `production-owner` | `production-apk-owner` |

### Android

- Link the authorized EAS project and set its project ID in Expo config. Configure `preview` and `production` EAS environments with the HTTPS API origin.
- Configure a protected upload keystore through EAS-managed credentials or an authorized secret-backed build. Do not add `credentials.json`, keystores, service-account JSON, or key properties to Git.
- Build and review a signed internal candidate before any production profile:

  ```sh
  eas build --platform android --profile preview
  ```

- Verify the selected package ID, version, signing certificate and SHA-256 fingerprint, final embedded permissions, public API origin, app links, and Play policy/privacy declarations. Validate AAB/APK structure and install/test on physical devices with Metro stopped.
- For [website downloads](MOBILE_APPS.md), select the direct Android profile for the appropriate app. Compare its signer with the approved installed-app certificate, check upgrade compatibility and verify the SHA-256 again after downloading. A file that passes the website's path checks still needs signing and device verification.
- After the internal build passes, an authorized build operator can generate the AAB with `eas build --platform android --profile production` from `apps/mobile`. Verify the APK using `apksigner verify --verbose --print-certs candidate.apk`. For the AAB use `jarsigner -verify -verbose -certs candidate.aab`, inspect the certificate with `keytool -printcert -jarfile candidate.aab` and run bundletool validation and base-manifest inspection. Compare to the expected certificate for each distribution path, distinguishing the upload and app signing keys. Reject a debug signer. See [Android bundle signing](https://developer.android.com/build/building-cmdline) and [APK verification](https://developer.android.com/tools/apksigner).
- Use a dedicated enrolled device. Confirm its authorization without recording its serial. Install the approved internal APK or appropriate signed split set without destroying an existing user's installation. Cold-launch without Metro, restart, exercise session restore, revoke the session and retest after a network interruption. Capture version and redacted outcomes.
- The local generated Gradle template has a debug signing config for its release variant. Expo EAS injects the configured signing credentials during its build; do not distribute a local Gradle release artifact. See [Expo Android build details](https://docs.expo.dev/build-reference/android-builds/).
- Do not submit to a Play track until an authorized owner approves the exact artifact and rollout plan. The current `eas.json` submission setting references an external service-account path that is not present in the repository; supply it only through an approved secret-backed workflow if submission is later authorized.

### iOS

- Use a supported macOS host with Xcode/iOS SDK and Apple signing access, or an authorized EAS macOS builder. Windows resolved the Expo config but explicitly skipped iOS native project generation; no signed archive is verified.
- Link the authorized EAS project and configure Apple distribution certificate, provisioning profile, and App Store Connect access through the approved credential flow. Do not commit credentials.
- Build an internal candidate with `eas build --platform ios --profile preview`. Verify the selected bundle ID, build number, entitlements, owner photo-library purpose text, privacy manifest, URL schemes/domains, signer and API origin.
- For the [internal ad hoc path](https://docs.expo.dev/build/internal-distribution/), confirm the test devices are in the current [provisioning profile](https://developer.apple.com/help/account/provisioning-profiles/create-an-ad-hoc-provisioning-profile/). Install through the approved private device path. Cold-launch without Metro, retest session, photos, permissions, backgrounding and offline recovery on iPhone and iPad. TestFlight upload is outside this handoff.
- The release operator can prepare an authorized Xcode distribution archive or `eas build --platform ios --profile production` without submission. Check the exported app with `codesign --verify --deep --strict --verbose=2` on macOS. Compare the signer, team ID, identifier, entitlements, profile validity, build number and embedded origin with the approved record. Keep profiles and device identifiers out of the reports.

EAS project linkage, certificates, keystore, build artifacts, and app-store accounts were not available during this audit. No build or submission should be described as complete until its artifact and signer have been checked.

### Physical accessibility matrix

Every cell is open. Use the signed internal builds with synthetic staging accounts. Record device model, OS, build hash, assistive technology, keyboard, text size, result, defect reference and tester for each cell.

Use a copy of `operations/device-runs.csv`. It separates gestures, keyboard and large text into 18 unexecuted cases. On Android enable [TalkBack](https://developer.android.com/guide/topics/ui/accessibility/testing) in Accessibility. On iOS enable [VoiceOver](https://support.apple.com/en-asia/guide/iphone/iph3e2e415f/27/ios/27) in Accessibility. Navigate by swipe and touch exploration, activate with double tap and verify heading and control navigation, including the VoiceOver rotor. Use platform keyboard navigation and its screen-reader shortcuts. Confirm focus is visible and speech does not disclose passwords or OTPs. Use disposable accounts for irreversible test actions.

| Journey | Android TalkBack | iOS VoiceOver |
| --- | --- | --- |
| Tenant signs in, searches, filters, saves, books, reviews and deletes a disposable account | Unverified | Unverified |
| Owner verifies identity, creates and edits a listing, uploads and reorders photos, accepts and completes a visit | Unverified | Unverified |
| Administrator reviews owners and listings, enters rejection reasons, pages through queues and closes support tickets | Unverified | Unverified |

For each journey, check spoken labels, roles, states, validation errors, loading and completion announcements. Traverse forward and backward with gestures and a hardware keyboard. Check focus after navigation and dismissal, keyboard activation, absence of traps, and accessible escape or back behavior. Repeat at the largest supported system text size and in both orientations. Record obscured controls, truncation and scroll reachability. The browser text simulation does not satisfy any cell.

## 7. Reproduce the candidate and record approval

1. Start from a clean checkout of the candidate above with automatic line-ending conversion disabled. Verify `git rev-parse HEAD`, `git rev-parse HEAD^{tree}` and the SHA-256 of the Git bytes of `package-lock.json` against [DELIVERY.md](DELIVERY.md). Record the actual OS and tool versions.
2. Run `git diff --cached --check` before committing. Run redacted scans on the complete tracked export, staged diff and local refs including reflogs. Inspect unreachable objects separately with a redacting scanner. Record object IDs and counts only. Check `git status --porcelain=v1 --untracked-files=all` after the commit and after verification.
3. Run `npm ci --no-fund`, `npm run lint`, `npx --no-install eslint scripts e2e playwright.config.ts`, `npm run typecheck` and `npm audit --audit-level=low`. Use fresh isolated local databases. Follow [README.md](../README.md) for the restricted test login and a separate seeded browser database. Set both `TEST_DATABASE_URL` and `TEST_APP_DATABASE_URL` to distinct logins on the same loopback `findnearpg_test` instance. The suite recreates that database. Run `npm test`.
4. Build a local web preview with local mail and synthetic data. With the disposable preview healthy, set `E2E_DISPOSABLE=1` and `PW_CHANNEL=msedge` and run `npm run test:e2e -- --reporter=list`. Stop the preview. In a clean process set `NODE_ENV=production`, `EXPO_PUBLIC_APP_ENV=production` and `EXPO_PUBLIC_API_URL=https://api.example.invalid`, then run `npm run web:build`. Scan the resulting bundle and check the account deletion route.
5. Attach the results and hashes to the tested revision. Reverify changed code and dependencies on the new candidate. Record acceptance or remediation of remaining medium issues with the person responsible and review date. Mandatory security, migration, staging, signing, accessibility and operational checks still require independent evidence.

## 8. Web candidate and final approval

Obtain owner-approved configuration evidence for the actual origins and service bindings. Compare sanitized deployment metadata with the signed clients' embedded origins and server `PUBLIC_API_URL`. The web export routes to same-origin `/api`. Confirm proxy forwarding, ingress identity and TLS peer on approved staging. Keep production probes pending unless separately authorized.

Check that a request ID links a deliberately failed staging request to one redacted log event. Search the controlled capture for synthetic markers in query strings, headers, cookies and bodies. Require a generic client error. Confirm dashboard and paging coverage for errors, latency, pools, mail, missing mounts, backups and deletion retries. Verify an operator receives, acknowledges and clears an authorized test alert. The database-backed health endpoint alone cannot verify those systems.

The local production-shaped web export passed with a dummy `.invalid` API origin. Before a web release, deploy only to authorized staging and verify API proxying, SPA/deep-link refresh, HTTPS, cookie forwarding, CORS, CSP/security headers, cache rules, compression/MIME, asset 404 behavior, and phone/tablet/desktop owner/tenant/admin journeys.

The release owner must record the approved commit and lockfile hash; secret rotation evidence; staging environment/project identifiers; pre/post database and upload comparisons; backup/restore and rollback proof; test timestamps; artifact hashes/signers; policy/privacy review; support and monitoring owners; and explicit release approval.

**Do not deploy automatically.** The repository remains **NOT READY FOR PRODUCTION** until every high-severity and owner-controlled gate in [AUDIT.md](AUDIT.md) is closed with verifiable evidence.
