# Database and storage recovery evidence

## Phase 5 restore admission · 12 December 2026

**F-02 high · BLOCKED.** The [infrastructure record](operations/phase5-infrastructure-owner.md) is missing. No source backup ID or digest, matching upload snapshot ID or digest, shared checkpoint, isolated destination or restoration approval exists in the supplied evidence. The Phase 4 ZIP checksum covers code and reports only. No database restore, migration, copy plan, apply, file operation or rollback ran.

| Later evidence required | Responsible owner and verification | Current result |
| --- | --- | --- |
| Sanitized source pair | Data and storage custodians independently verify both SHA-256 values, per-file manifest, consistency point and erasure ledger. Confirm immutable originals and isolated destination. | Not supplied |
| Restore and planning | DBA verifies restore and inventories schemas, migration history, rows, primary identifiers, sequences, relationships and files before migration. Review a plan-only copy and record its digest. | Not authorized |
| Apply and reconcile | Obtain a new plan-specific approval. Compare counts, identifier sets, foreign keys, sequence positions and file hashes. Check tenant, owner and administrator journeys. | Not authorized |
| Rollback and recovery | DBA and SRE rehearse reversal with writers controlled. Preserve newer writes, uploads and erasures, repeat the security gates and measure recovery against signed objectives. | Not tested |

Prior disposable rollback measurements remain local evidence only. No existing-data restore or recovery objective has been verified.

## Phase 4 local security and recovery · 12 December 2026

**F-04 high · local controls verified, hosted blocked. F-02 high · existing data unverified. NOT READY FOR PRODUCTION.**

The independent [catalog verifier](DATABASE_SECURITY_ENFORCEMENT.md) and API startup now catch all four earlier misses on `6f10a8e24b32`. [Regression results](DATABASE_SECURITY_REGRESSION_RESULTS.md) cover all eight mandatory cases plus additional changes. No privileges were added to the application for verification. Both previous SQL checks passed against a fresh private fixture. The private reader had no application grants. The trial SELECT grant could not see the protected ledger and was removed. Only the existing service path checks ledger rows at startup.

On a new loopback database, migrations 001–011 applied in order. Four synthetic deletion jobs were seeded, including linked and unlinked records. The test transaction took the migration advisory lock, dropped the 011 index and removed exactly its marker. At ten entries a conflicting writer forced `55P03` after 3,095 ms. The attempted migration left the index absent and history at ten. Reapplication installed only 011, restored eleven entries and passed startup. Two no-op replays succeeded. The combined digest across 18 application tables stayed `f9b138580b92edd3f8db0334b72be61763f25195f12a1ede91bb6235ef3e6cc9`. Ordered names and index presence were checked separately at each step. This was a synthetic transactional reversal test. The earlier backup and upload tests below remain historical.

**No existing-data recovery claim.** The authorized DBA must rehearse backup, restoration and reversal using the approved sanitized copy and matched uploads, compare rows, identifiers, relationships, file hashes and erasures, and measure approved RPO/RTO. Re-run both gates after recovery before releasing traffic. Retain migration 011 unchanged for staging. The previous faster lookup and parent deletion came with 13.6–18.0% more linked insert time and 36.3–40.6% more linked WAL in synthetic tests. Representative staging evidence and DBA approval remain outstanding.

## Historical recovery record

## Phase 3 independent checks · 12 December 2026

**F-04 high · local denials passed, drift coverage incomplete. F-02 high · existing-data migration BLOCKED.** All checks below used the unchanged Phase 2 source and disposable PostgreSQL 15.20 with separate SCRAM logins. No hosted resources were contacted.

### Runtime and operator controls

Before correction the fresh database granted TEMP via PUBLIC. Startup rejected the explicit runtime login. The manual ACL procedure ran first in inventory mode. Wrong database, wrong fingerprint and stale approval replay all failed. A direct grant and an inherited grant each forced rollback of the PUBLIC change, with the pre-trial fingerprint preserved. With the excess grants removed, correction committed. Another role's explicit TEMP grant remained effective. No evidence of a partial commit appeared in these cases. The procedure cannot prevent later drift or identify an unrelated host with matching names. It requires operator control of concurrent ACL edits.

After correction the restricted login returned HTTP 200 on the local health route. The inventory found three reachable roles, no additional membership or app object ownership, no elevated flags, 35 policies and no unexpected definer paths. Twenty direct probes returned SQLSTATE 42501.

| Denied operations | Count |
| --- | ---: |
| Create roles or databases, grant membership, switch to administrator or broad reader | 5 |
| Temporary and permanent table creation in private and public schemas, alter an app table, create a schema | 5 |
| Read sessions, raw email, password hash, counters, mail outbox, OTP data or deletion jobs | 7 |
| Direct invocation of internal notification and trigger functions | 2 |
| RLS bypass attempt through a query with row security disabled | 1 |

Rollback restored the session identity. Normal API workflows passed. Membership outside the approved set, database CREATE, PUBLIC schema CREATE, direct TEMP, inherited TEMP and PUBLIC TEMP each caused startup verification to fail. Revocation restored acceptance. Provider-specific roles were absent in the local cluster. Their hosted grants remain unverified.

### Additional F-04 regression coverage

| Disposable drift introduced by the test administrator | Candidate startup | [Separate SQL check](operations/phase3-access-regression.sql) |
| --- | --- | --- |
| Direct SELECT on user email | Accepted | Rejected private-data grants |
| PUBLIC EXECUTE on a definer trigger routine | Accepted | Rejected function ACL |
| ADMIN OPTION on the runtime membership | Accepted | Rejected membership delegation |
| RLS disabled on shortlists | Accepted | Rejected table protection |

The test administrator reversed every change. The supplemental check passed after each reversal and on the restored database. It rejected a deliberately wrong expected database. The application login could not grant itself membership or change the table in the clean fixture. The drift trials establish a detection gap. They do not establish that an unauthenticated caller can alter grants.

For this exact schema use `psql -X -w` with `ON_ERROR_STOP`, the reviewed `expected_db`, `runtime_login` and `migration_login` variables and file `docs/operations/phase3-access-regression.sql`. Verify the server separately and use a protected connection profile. Run alongside the role inventory. Require a successful exit before acceptance and after ACL changes. Counts of 19 tables and 21 definer routines are revision-specific. This test cannot certify individual policy logic, later changes, every possible ACL, provider-role presence or live transport security. Database security and SRE own enforcement and review.

### Migration and paired recovery

- The normal runner applied 001–011 in filename order on an empty database. A second run and a final run were no-ops. A controlled reversal removed just index 011 and its ledger entry. A concurrent writer lock then forced the real migration to fail with SQLSTATE 55P03 after 3,070 ms. Neither index nor ledger entry remained. Releasing the lock let the runner apply only 011. Ledger counts were **11 → 10 → 10 → 11 → 11**.
- An independent SHA-256 over ordered row contents for all 18 data tables remained unchanged, including four linked/unlinked and pending/completed job markers. Ledger names and index existence were checked separately. The name-based runner alone does not attest historical SQL contents. Keep the source checksums with the migration record.
- The browser fixture was stopped before a paired local backup. A new custom archive with SHA-256 `6d0419a31dd47b84a6fecf7c2697de474c64b9c5952114700c57307a7ac0183f` restored to a different fresh database in one transaction. A truncated in-memory sample failed digest verification. Before and after, normalized full-row aggregates and counts matched for 19 tables, all 19 foreign keys were validated and all nine referenced uploads matched by SHA-256. Source checks were repeated. The restored API returned HTTP 200. The target's TEMP restriction was provisioned separately. Database dumps and uploads are excluded from the handoff.
- No old customer backup, sequence-heavy installation, hosted migration, site failover or recovery target was verified. The DBA and storage owner must complete the signed [staging process](STAGING_INVENTORY.md) before those actions.

## Retained Phase 2 findings

## Phase 2 · 12 December 2026 · Local database changes only

**F-02 and F-05 high · BLOCKED.** No approved project, backup pair or restore permissions. DBA and storage owners must satisfy [the handoff](STAGING_INVENTORY.md) before any hosted plan. No hosted database, inventory, restore, schema copy, role change, erasure reconciliation or rollback was executed. Prior synthetic recovery remains baseline evidence only.

**F-04 high · locally verified on candidate `8b66a875e64e` · hosted BLOCKED.** A new PostgreSQL 15.20 loopback cluster with distinct SCRAM logins confirmed TEMPORARY via the database PUBLIC ACL. Migration 009 only manages role membership. The [PostgreSQL privilege reference](https://www.postgresql.org/docs/15/ddl-priv.html) describes this database default. Revoking a login's direct grant alone cannot cancel PUBLIC access.

- `apps/api/src/db.ts` now checks the login and reachable roles for TEMP, database or schema CREATE, unexpected memberships, elevated flags and application relation or routine ownership. The existing local single-login fallback is unchanged. Explicit runtime logins must pass the check. Role drift after startup still requires monitoring and fresh connection checks.
- The [manual ACL procedure](operations/restrict-runtime-temp.sql) ran against the dedicated local trial only. Its read-only default returned the database ACL fingerprint. Wrong database, invalid approval fingerprint and replay were rejected. A remaining group TEMP grant forced rollback with the original fingerprint preserved. With that grant removed, the reviewed local change committed and effective TEMP became false.
- Direct runtime tests denied temporary DDL, app DDL, schema creation, switching to the database administrator, session reads, email reads and counter-table reads with SQLSTATE 42501. The API health request returned 200. Adding an unrelated group, schema-creation rights or direct TEMP separately failed startup verification. Reverting each grant restored acceptance.
- The role inventory returned three reachable roles, zero unexpected memberships, elevated flags, other logins or app ownership, no CREATE or TEMP, 35 policies and zero unexpected definer paths. The catalog had 19 tables with RLS, 19 validated internal foreign keys and 21 definer routines with no public execution. Actual provider roles were absent. Hosted TLS, real grants and provider denials remain untested.

### DBA change and rollback procedure

Use only after verifying the dedicated project, endpoint, TLS, database and written DBA authority. This change is deliberately outside automatic migrations. On shared or ambiguous databases stop and obtain an isolated target or a provider-approved ACL design.

1. Record the prechange database ACL, roles, inheritance, owners and dependencies. Identify all legitimate TEMP consumers. Have the DBA pre-grant required access to approved non-runtime roles separately and verify it. Freeze concurrent ACL edits.
2. Run `psql -X -w` with the approved secure connection profile, `expected_db`, `runtime_login` and the manual script as `-f`. Omit approval variables for inventory. Verify the reported fingerprint against the reviewed state. The fingerprint detects input drift and cannot grant authority.
3. Only under separate signed change approval, rerun in a scoped session with the reviewed `approved_acl_sha256` and `approved_action` set to `remove-public-temp-on-dedicated-database`. The change affects every user inheriting that ACL. On any residual runtime TEMP grant the transaction rolls back. Do not use this procedure on a shared project.
4. Recycle affected sessions, rerun the read-only role inventory and exercise both denied and legitimate operations. If required access fails, hold traffic and prefer an approved specific grant. To revert, the DBA restores the exact recorded ACL, removing only change-specific grants after checking for newer changes. Restoring the PUBLIC grant reopens F-04 and blocks candidate startup. Keep the release on hold until retested.

**F-14 low · local migration trial passed.** Migration 011 applied to a ten-migration database. A synthetic marker job was added. A local rollback transaction removed only the new index and corresponding migration record. The count returned to ten, the index disappeared, the uncovered FK count returned to one and the marker remained. The normal runner reapplied 011, retained the marker, returned to 11 migrations and reported 48 usable indexes and zero uncovered FKs. This is an index rollback test, not an existing-data cutover.

Before any hosted apply, review [measured costs](LOAD_TEST_EVIDENCE.md), authorize a write pause and monitor build duration. A standard transactional build takes a write-blocking lock. The three-second lock timeout limits acquisition only. On failure the migration runner rolls back. For an approved post-commit reversal, verify no later dependency, lock the migration process, verify the exact index definition and restore the previous application revision. In one reviewed transaction remove only `findnearpg.account_deletion_jobs_user_idx` and its `011_deletion_job_user_index.sql` ledger row, checking affected counts and data before commit. Substitute only the independently verified schema. Prevent automatic reapplication until the source decision is settled.

## Earlier recovery record

**12 December 2026 · F-02, F-03 and F-04 high · F-11 and F-13 medium · F-14 low**

The DBA and storage owner own the paired recovery. API security owns the privilege tests. **Locally verified** on synthetic data only. Existing installation history, hosted TLS, migration, restore and rollback are **BLOCKED** by the [missing staging inputs](STAGING_INVENTORY.md).

## Two distinct local fixtures

### Legacy backup and paired uploads

A fresh loopback PostgreSQL 15.20 cluster restored a synthetic custom archive into a control database. A new custom backup and paired copy of its upload directory were restored separately. The comparison repeated the read-only inventory and normalized data-only export, including stored identifiers and relationship values. The new inventory equaled the control. A second read found the control unchanged. A truncated backup failed checksum validation, and a wrong expected database stopped inventory.

| SHA-256 scope | Digest |
| --- | --- |
| Input fixture | `020b2135497e727c3c600a584031d7d74a2506c27d3952f7661c9f4d841d6e6a` |
| New synthetic custom backup | `5109eeee2f8ce6f91d0de7a013b113a131c86723d6a78f28b21bb4dcd699e337` |
| Control and restored data without variable dump restriction markers | `a82ee8cf0e31ecc0619ea56e1d0b28dcf13adfed55a5a03be399a8e92235f077` |

| Legacy tables grouped by equal counts | Before per table | Restored per table |
| --- | ---: | ---: |
| schema_migrations | 7 | 7 |
| app_users, plan_definitions | 3 | 3 |
| booking_requests | 2 | 2 |
| moderation_events, notifications, owner_documents, owner_profiles, properties, property_photos, reviews, room_types, shortlists, support_requests | 1 | 1 |
| auth_sessions, email_tokens, mail_outbox | 0 | 0 |

All 17 tables had RLS. All 18 foreign keys were validated and internal. The 17 definer functions had search paths and no public execution. Two referenced files matched by SHA-256. No sequence was present. Restore and comparison took 2.60 seconds on this host, excluding environment provisioning and service recovery. There was no observed fixture loss. Existing-data loss, RTO and RPO remain unmeasured. Neither archive is a staging backup.

[Earlier copy evidence](DELIVERY.md) records a synthetic rehearsal comparing all 16 source data tables, keys and two files. This pass repeated backup recovery, not the schema copy. It issued neither a hosted plan nor an apply.

### Fresh private schema and access review

The unmodified API suite recreated its own empty database and applied migrations 001–010. The packaged inventory ran in read-only mode. The [supplemental SQL](operations/runtime-inventory.sql) adds aggregate privilege, ownership and index checks. Use `psql -X -w` with an approved connection profile and supply `expected_db`, `runtime_login` and `migration_login` as non-secret variables. Its mismatched-database test stopped with nonzero exit. A successful query only collects evidence. Compare the values below and review direct ACLs, defaults and nested roles separately.

| Observation | Actual result and limitation |
| --- | --- |
| Tables and policies | 19 tables, all with RLS, 35 policies, zero public table grants. No provider `anon` or `authenticated` roles on this cluster. Their denial is untested. |
| Foreign keys and indexes | 19 validated FKs, no external references. All 47 indexes valid and ready. One FK lacked a leading index, `account_deletion_jobs.user_id` in migration 008. The only index there covers `id`. Measure deletion and queue writes at approved scale before proposing a reviewed forward migration. |
| Schema and identity | No sequences or identity columns. No live evidence for sequence advancement. All 21 definer functions had `search_path=findnearpg, pg_temp` and zero public execute grants. Review function owners, bodies, execute grants and trusted schema writers again on staging. |
| Restricted login | Only the test login, `findnearpg_runtime` and `findnearpg_api` were reachable. Neither group can log in. No elevated flags, app relation, routine or schema ownership, permanent schema creation or app/public DDL permissions. Email, session and counter table reads were denied. |
| F-04 privilege gap | The runtime login **could create a temporary table** before hardening. On this dedicated disposable database only, revoking database TEMPORARY from PUBLIC changed the same probe to SQLSTATE 42501. Permanent DDL remained denied. No candidate migration or provider setting changed. Repeat with approved database ACLs, including inherited permissions, before acceptance. |

The database-level TEMP grant affects every login inheriting it. On a dedicated target, first inventory legitimate consumers. The DBA must approve a scoped change and restore any required grants to specific non-runtime roles. A direct revoke on one login cannot remove access inherited via PUBLIC. Recheck new sessions, required workflows and role inheritance. Do not apply a blanket revoke in a shared provider database.

`apps/api/src/db.ts` uses a separate request pool, transaction-local `findnearpg_api` and server-supplied identity. The startup check inspects selected flags, role membership and active-schema CREATE. It does not prove absence of TEMP, extra memberships or object ownership. The process also retains a privileged pool for auth and service work. Inventory every privileged call, keep migration authority separate from ordinary traffic and evidence least privilege for service operations. Prevent clients from accessing either SQL login or supplying trusted identity context.

`apps/api/src/database-config.ts` enforces a validating CA and port 5432 for recognized Supabase direct/session hosts. Other hosts retain connection-string behavior. Loopback tests did not use hosted TLS. Verify both actual logins, endpoint identity, CA validity, negotiated TLS and rejection of an untrusted certificate in an authorized test environment. Reject any unverified alternative route.

## Access acceptance matrix

Use isolated synthetic users, two unrelated tenants and owners, and a separate admin. Record each expected success and denial, object counts and absence of side effects. Every hosted row is **NOT TESTED**.

| Actor and scope | Allow | Deny or constrain | Local evidence |
| --- | --- | --- | --- |
| Public browser and provider roles | Approved public listing discovery via API | Unapproved content, raw private schema, private media, bookings and admin operations | API listing checks, anonymous SQL yielded zero booking rows. Provider roles absent. |
| Tenant | Own shortlist, valid booking, review after completion | Owner listing creation, unrelated booking details, another user's records, premature review and duplicate requests | API and browser regression cases |
| Owner | Own listing, uploads, photo order and related visit transitions | Other owners' listing changes, unrelated tenant history, raw email and self-approval | API ownership, contact visibility and booking cases |
| Admin | Moderation with a reason, platform stats and paged queues | Self-service admin signup and privilege changes via normal accounts | API role and pagination cases |
| Reset or deletion | Authenticated confirmation, current account handling, anonymized receipts and cleanup status | Old sessions, wrong/expired codes, unrelated files and restored deleted records | API revocation and deletion cases. Restore-time erasure replay still pending. |
| Restricted SQL | Required functions and RLS-filtered queries | Permanent and temporary DDL, raw email, session and limit tables, role escalation, schema ownership | Direct permission probes returned 42501 for denied operations after local TEMP change. No hosted principal tested. |
| Migration role | Approved DDL on the disposable target | Use as the request login or source of unreviewed privileges | Distinct test logins. Hosted service and migration grants outstanding. |

## Authorized rehearsal sequence

1. **Freeze and identify.** Obtain the scoped approvals in [staging inventory](STAGING_INVENTORY.md). Pause writers, background jobs, mail and upload mutations. Record a common checkpoint and deletion ledger. Verify database and storage backups independently against signed manifests before restoring to an empty, isolated staging copy. Preserve the immutable originals.
2. **Inventory before planning.** Run the packaged `operations/inventory.sql` against the authorized copy with expected database and `app_schema=public`. Review every relation, migration file digest and ledger entry, grants, default privileges, extensions, triggers, PK/FK graph, unique constraints, identities and sequence ownership/state. Compare storage references to contained paths and hashes, including pending deletion jobs. Record discrepancies without moving files. Prove the target and separate target mount are empty.
3. **Plan approval.** The utility uses a single database and lists all source base tables except `schema_migrations`. Stop for a mixed-use schema, active writers, unexpected tables, unresolved dependencies or unreviewed schema drift. Review this preflight first. The tool requires `DATABASE_SCHEMA=findnearpg` and `DATABASE_SCHEMA_COPY_CONFIRM` set to the exact direction `public->findnearpg` even for a plan. Only an authorized operator may set it in a scoped process after written plan approval and backup review. Set distinct `SOURCE_UPLOAD_DIR` and `TARGET_UPLOAD_DIR`. Never bypass the guard.
4. **Plan only.** In that process run `npm run db:schema:copy -- --from=public --to=findnearpg` without an apply flag. Save the aggregate result and clear confirmation. The plan reports a count only. It does not prove compatibility, empty tables or file integrity. Compare the count and detailed independent inventory before requesting separate written apply approval.
5. **Apply and validate only after review.** The operator may then re-establish the scoped confirmation and add `--apply` on the approved disposable target only. The utility checks empty tables, runs migrations, handles the initial plan catalog, copies files and rows, compares source columns and keys in both directions and verifies file hashes. Target DDL and files can outlive a failed row transaction. Preserve evidence and retry on a fresh target.
6. **Acceptance.** Compare before/after counts per table, bidirectional PK sets and complete rows, FK validity and orphan counts, grants, RLS, sampled user journeys and every referenced file digest. Independently check generated values, standalone sequences, ownership, increment, last value, called flag and next insert on a disposable copy. The utility converts owned sequence values to JavaScript numbers and uses an ascending maximum. Stop for unsafe integers, custom/descending or unowned sequences until separately handled. Confirm no missing or unexpected files and reconcile prior erasures before enabling reads.
7. **Rollback drill.** Simulate a failed cutover with writes still paused. Route the isolated test app back to the intact source and matching uploads, verify health, sessions, counts, hashes and role workflows. If any new writes occurred, freeze again, preserve both states, capture database and upload deltas and reconcile acknowledged writes and deletions into a new verified recovery target. Never overlay an old backup onto newer data. Record last durable marker, losses, recovery time, independent reviewer and approval before reopening.

A missing ID, hash mismatch, unexpected privilege, unapproved target, unbounded loss or failed role journey blocks acceptance. No shared-storage cleanup or quarantine was performed.
