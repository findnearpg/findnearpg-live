# Database security enforcement

**12 December 2026 · Phase 4 · 6f10a8e24b32 · NOT READY FOR PRODUCTION**

The API and the independent verifier now check the same catalog rules. Both must pass before traffic. This work was exercised on disposable PostgreSQL 15.20. The hosting platform, target, protected pipeline, production roles and monitoring schedule have no approval or verification here.

## Why Phase 3 missed four changes

The old `apps/api/src/db.ts` checked active schema, reachable role names, elevated attributes, ownership, CREATE and TEMP. Its boolean check was insensitive to each of these changes.

| Phase 3 change | Missing decision | Phase 4 enforcement |
| --- | --- | --- |
| Runtime can read raw `app_users.email` | A column ACL changes without changing flags or ownership. | Check effective SELECT for each reachable identity and compare all column and relation grants. |
| PUBLIC can call `review_listing_content()` | Ownership stays fixed when a trigger routine becomes executable. | Expand default and explicit function ACLs, detect PUBLIC on definers and compare the entire non-owner EXECUTE set by signature. |
| Runtime membership has ADMIN OPTION | Reachability is identical before and after delegation. | Check individual membership edges and delegation for the login and both groups. |
| RLS disabled on `shortlists` | No relation security flags or policy definitions were checked. | Match RLS flags for all 19 tables plus the names, roles, commands, permissiveness and predicates of 35 policies. |

The independent [Phase 3 SQL](operations/phase3-access-regression.sql) detected all four but was outside startup. The [control matrix](DATABASE_SECURITY_CONTROL_MATRIX.md) also covers alternative grants, same-name substitutions and altered functions. [Regression results](DATABASE_SECURITY_REGRESSION_RESULTS.md) record actual exits.

## Identity boundaries

| Process | Inputs and responsibilities | Limits |
| --- | --- | --- |
| Migration runner | Approved DBA job, isolated owner credential, backup, reviewed ordered SQL 001–011 and schema history. Verify the owner and grants independently. | Separate change authority. The verifier never runs migrations or fixes grants. |
| Deployment check | Separate protected job with a fresh catalog reader connection, approved target and pinned runtime and owner names. | No application grants needed. No migration credential, service credential, dotenv or client bundle. |
| API startup | `server.ts` calls `verifyDatabaseBoundaries` before creating the app, timers or listener. The existing service pool checks its identity, ledger relation and exact names. The restricted pool verifies the active schema and catalog. | Sessions must use different identities and agree on database and namespace OID. The owner defaults to the existing service identity. Pin `SECURITY_OWNER_ROLE` if different. The service must already be allowed to read the ledger. |
| Request path | Dedicated login inherits `findnearpg_runtime` which inherits `findnearpg_api`. Both groups are NOLOGIN. `withUser` sets the API role and caller context within the transaction. | No new database grants or verification secrets. The existing service pool still handles authentication and privileged work. Audit its grants separately on staging. |
| Recurring check | A separate reader account under monitoring ownership runs the same catalog checks on demand. | No application table reads, persistent mutations, schedule activation or automatic response. |

The existing single-login exception applies only to local development without an explicit request URL. Such a run provides no release evidence. Staging and production require distinct logins. Keep application secrets server-side. Never run the API with the migration job's environment or expose reader credentials to mobile or web clients.

## Mandatory release sequence

1. **Hold traffic.** Obtain the [credential evidence](CREDENTIAL_REMEDIATION.md), [signed staging authorization](STAGING_INVENTORY.md), verified backup and restore point, matching upload inventory, rollback owner and approved operation window. Pin the source manifest, dependency lock, security profile, server version, project, certificate peer, database, schema and roles independently. Stop on ambiguity.
2. **Migrate the authorized copy.** The DBA runs `npm run db:migrate` only under the approved change plan. Inspect all eleven ordered migration names, application data and index state. Compare with signed history and migration content. A ledger of names alone cannot attest SQL bytes. Keep operator ACL repair separate from migrations. Freeze unrelated catalog changes during validation and cutover.
3. **Require an independent job.** Install the pinned source and dependencies in an isolated runner with `tsx` available. Supply only the [reader settings](DATABASE_SECURITY_MONITORING.md). Run `npm run --silent db:security:verify -- --json` and capture stdout and the process status separately. Accept only exit 0, version 1, operation `verify`, a fresh `pass`, the expected schema and profile digest and an empty findings list. Reject malformed, missing, stale or mismatched output, timeouts and all nonzero statuses. Never convert a failed job into a warning. Store the result against the approved target and candidate.
4. **Check readiness on the same target.** Require the [DBA inventory](operations/runtime-inventory.sql) and [independent SQL check](operations/phase3-access-regression.sql) for the private schema, review provider roles and actual TLS, then launch a gated API instance with ingress held. Startup independently blocks catalog drift, missing migrations and unavailable checks. Require `GET /api/health` and real approved role journeys. Hold all old and new traffic if permissions are unsafe. Repeat after a restore, change of role, policy, schema, build or target.
5. **Leave release approval separate.** Require both jobs, evidence review and all remaining [release gates](RELEASE.md). This repository has no connected deployment controller to configure here. The release owner must make the verifier a required dependency of traffic promotion and demonstrate a failed rehearsal cannot advance. No hosted integration or rollout was attempted.

Each inspection uses one pinned client, a [repeatable-read, read-only transaction](https://www.postgresql.org/docs/15/sql-set-transaction.html), local catalog search path, two-second lock timeout, eight-second statement timeout and rollback. Service and request snapshots are separate. No check promises to prevent changes committed later. The independent reader cannot see migration rows under RLS. A trial column grant still returned an empty ledger, so that grant was removed on the disposable copy. The catalog check covers migration effects including the partial index. The DBA and startup independently enforce the protected ledger. Do not grant BYPASSRLS to make a reader see it.

## Maintaining the reference

`apps/api/db/security-expectations.json` was derived from two clean local applications of the reviewed migrations under `findnearpg` and `public`. Only controlled keys, states and digests are stored. `security-catalog.ts` normalizes function CRLF, sorts ACLs and policy roles and fingerprints canonical data. `database-security.ts` also checks live identities, privileges and ownership. The full `matched.profile` is SHA-256 over the JSON serialization of the merged common and schema-specific controls. Source SHA-256 separately covers the checking code.

For an approved change, build two empty disposable schemas from reviewed SQL, use `readOnly` and `catalog` on those fixtures, independently inspect all differences against the migration review, update the explicit migration list and expectations together and rerun the full tests. Never learn an allowlist from a failing installation. PostgreSQL deparsing, extensions in the application schema or provider grants may differ. An unreviewed difference blocks promotion. Verify the target version and approve a reviewed profile under change control before retrying. Coverage excludes unrelated schemas' routine bodies, arbitrary extensions, out-of-band provider access, unrestricted service behavior and application-level authorization semantics. Test those separately.
