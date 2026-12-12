# FindNearPG release and rollback gates

**Current disposition: NOT READY FOR PRODUCTION.** This checklist records evidence that an authorized release owner must collect. It does not authorize production changes or automatic deployment.

The [local verification report](DELIVERY.md) is tied to candidate `c4386b8d2acb7565c38ac334f170b4bd32b2b13c` and lockfile SHA-256 `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59`. This is a local engineering checkpoint. No external approval or risk acceptance is recorded.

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

- The provider owner must revoke/rotate the historical database password identified in [AUDIT.md](AUDIT.md#f-01--historical-database-credential-remains-in-an-unreachable-git-object).
- Confirm through the provider that the old value no longer authenticates; review database access logs for unexpected use and identify affected clones, backups, CI caches, and mirrors.
- After preserving needed repository state, remove the identified unreachable object from affected copies and rescan tracked files, refs, reflogs, and all objects. Avoid bulk pruning unrelated unreachable objects.
- Store replacement values only in an owner-controlled secret manager. Do not send them in chat, put them in Expo public variables, or add them to this repository.

**Gate evidence:** rotation timestamp/owner, old-value rejection result (without the value), access-log review, affected-copy remediation, and post-cleanup scan.

## 2. Identify and rehearse the existing database migration

Do this only on an authorized, isolated staging clone. The local rehearsal passed with synthetic data; the live schema and migration history remain unknown.

1. Identify the active schema, migration records, roles, grants, table/sequence counts, storage paths, and application version. Decide whether the deployment should stay on `public` or move to `findnearpg`.
2. Take an encrypted custom-format backup and separately back up referenced uploads. Restore the backup to a separate disposable database and verify that restore before running a migration.
3. Review the copy plan. For an authorized `public` to `findnearpg` staging rehearsal, configure the source/target URLs and upload roots only in the staging process environment, set `DATABASE_SCHEMA=findnearpg` and `DATABASE_SCHEMA_COPY_CONFIRM=public->findnearpg`, then run:

   ```sh
   npm run db:schema:copy -- --from=public --to=findnearpg
   npm run db:schema:copy -- --from=public --to=findnearpg --apply
   ```

   The first invocation is plan-only. The copy utility refuses production, a non-empty destination, an unconfirmed schema pair, missing columns, type mismatches, unsafe upload paths, and file hash mismatches. Review the backup and plan before adding `--apply`.
4. Compare row counts, full row contents, primary identifiers, foreign keys, sequences, and every referenced upload hash. Exercise tenant, owner, and administrator workflows against the migrated staging copy.
5. Keep the source schema and upload backup intact through the staging sign-off and any approved cutover. Never run test reset/seed scripts against shared databases.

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

Configure these server-side names in the staging secret manager or process environment after verifying the current config in `apps/api/src/config.ts`:

- `APP_ENV=staging` and a unique random `AUTH_SECRET` of at least 32 characters.
- `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, `APP_DATABASE_URL`, `APP_DATABASE_PASSWORD`, and explicit `DATABASE_SCHEMA` using the separated logins above.
- Exact HTTPS `PUBLIC_API_URL`, HTTPS `CORS_ORIGINS`, and `TRUST_PROXY` entries for the actual ingress only. The ingress must overwrite forwarded headers and block direct bypass.
- TLS-authenticated `SMTP_URL` and a verified non-example `MAIL_FROM`. Test success, certificate failure, provider rejection, timeout, rate limit, and retry behavior.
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

1. **Authentication** — Record peak concurrent users, sign-in arrival rate, legacy share, CPU and memory limits, pool sizes and the agreed latency and error budgets. Measure successful and failed logins plus first and repeat legacy sign-ins. Capture p50, p95, p99, throughput, saturation and failures over a sustained run. Verify upgrades only follow successful authentication. The local samples at 1, 4 and 10 are exploratory.
2. **Rate limits** — Use two replicas sharing a staging secret and store. Verify the 12-per-minute auth budget across signup, OTP, sign-in and recovery, independent routes, trusted client identity, expiry and rolling restart. Record latency, lock waits, deadlocks, pool use, cleanup backlog and recovery time. Simulate store unavailability only in an isolated test fixture. Confirm requests fail closed, responses stay generic and previously exhausted limits survive recovery.
3. **Uploads** — Write on host A, read on B with authorized and unauthorized accounts, restart or replace A, and compare file hashes. Restore a coordinated encrypted database and file snapshot to an independent host. Reconcile pending and completed deletions before serving restored content. Test volume loss and failback. Record actual data loss and recovery time against agreed objectives.
4. **Database** — Record table sizes, skew and expected read/write mix from authorized staging. Compare identical snapshots before and after migration 008. Use `EXPLAIN (ANALYZE, BUFFERS)` for the six lookups in [DELIVERY.md](DELIVERY.md) plus actual listing, booking, admin and deletion queries. Measure migration blocking, WAL, index growth, p95 and throughput. Use disposable copies for write trials. Verify cursor traversal under concurrent updates.

### Offline upload reconciliation

Use only an isolated local or authorized staging copy with writers and deletion workers paused. Verify the database, schema and upload root belong together. Back up both and check that no other installation shares this root. Use the maintenance login with complete visibility. From the repository root, preview with `npm --workspace @findnearpg/api exec -- tsx scripts/reconcile-uploads.ts`.

The preview returns a count and plan digest. Review the storage inventory against `property_photos`, `owner_documents` and pending `account_deletion_jobs` before applying. The command only considers ordinary UUID-named images in UUID directories older than 24 hours. The delay protects recent writes and does not define retention. To quarantine the same set, append `--quarantine=<reviewed-plan-digest>` to the preview command. Production mode is disabled.

Check the returned `.quarantine-*` folder, verify file hashes and rerun the preview. A stopped run can leave a partial quarantine because filesystem moves do not roll back with SQL. For recovery, inspect all such folders and restore reviewed files to their original relative paths without overwriting existing files. Keep restricted access and apply the approved retention policy to snapshots and quarantine. No periodic sweep or permanent purge is configured.

## 6. Build and verify signed mobile candidates

### Android

- Link the authorized EAS project and set its project ID in Expo config. Configure `preview` and `production` EAS environments with the HTTPS API origin.
- Configure a protected upload keystore through EAS-managed credentials or an authorized secret-backed build. Do not add `credentials.json`, keystores, service-account JSON, or key properties to Git.
- Build and review a signed internal candidate before any production profile:

  ```sh
  eas build --platform android --profile preview
  ```

- Verify package ID `in.findnearpg.app`, version, signing certificate and SHA-256 fingerprint, final embedded permissions, public API origin, app links, and Play policy/privacy declarations. Validate AAB/APK structure and install/test on physical devices with Metro stopped.
- The local generated Gradle template has a debug signing config for its release variant. Expo EAS injects the configured signing credentials during its build; do not distribute a local Gradle release artifact. See [Expo Android build details](https://docs.expo.dev/build-reference/android-builds/).
- Do not submit to a Play track until an authorized owner approves the exact artifact and rollout plan. The current `eas.json` submission setting references an external service-account path that is not present in the repository; supply it only through an approved secret-backed workflow if submission is later authorized.

### iOS

- Use a supported macOS host with Xcode/iOS SDK and Apple signing access, or an authorized EAS macOS builder. Windows resolved the Expo config but explicitly skipped iOS native project generation; no signed archive is verified.
- Link the authorized EAS project and configure Apple distribution certificate, provisioning profile, and App Store Connect access through the approved credential flow. Do not commit credentials.
- Build an internal candidate with `eas build --platform ios --profile preview`; verify bundle ID `in.findnearpg.app`, build number, entitlements, photo-library purpose text, privacy manifest, URL schemes/domains, signer, and API origin.
- Install via TestFlight or an approved device path and test account/session, image access, uploads, navigation, accessibility, large text, offline state, and account deletion on physical iPhone/iPad.

EAS project linkage, certificates, keystore, build artifacts, and app-store accounts were not available during this audit. No build or submission should be described as complete until its artifact and signer have been checked.

### Physical accessibility matrix

Every cell is open. Use the signed internal builds with synthetic staging accounts. Record device model, OS, build hash, assistive technology, keyboard, text size, result, defect reference and tester for each cell.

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

The local production-shaped web export passed with a dummy `.invalid` API origin. Before a web release, deploy only to authorized staging and verify API proxying, SPA/deep-link refresh, HTTPS, cookie forwarding, CORS, CSP/security headers, cache rules, compression/MIME, asset 404 behavior, and phone/tablet/desktop owner/tenant/admin journeys.

The release owner must record the approved commit and lockfile hash; secret rotation evidence; staging environment/project identifiers; pre/post database and upload comparisons; backup/restore and rollback proof; test timestamps; artifact hashes/signers; policy/privacy review; support and monitoring owners; and explicit release approval.

**Do not deploy automatically.** The repository remains **NOT READY FOR PRODUCTION** until every high-severity and owner-controlled gate in [AUDIT.md](AUDIT.md) is closed with verifiable evidence.
