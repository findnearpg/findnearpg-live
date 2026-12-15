# Staging inventory · F-05

## Phase 5 infrastructure owner intake · 12 December 2026

**F-05 high · BLOCKED.** No signed Approval B was supplied. The allowed hosted resource list is empty. No authorized staging project, endpoint, database, schema, API or frontend origin, storage target, sender, restore scope, operator, testing window, numerical limits or recovery objectives are established. No account or hosted inventory query was made.

The Phase 4 package's historical worksheet contains 32 empty staging entries, six empty origin entries and 26 empty capacity entries. It still identifies older sources. Use [request B](operations/phase5-infrastructure-owner.md) for this candidate. All resources and budgets must come from the responsible owner. [Record A](operations/phase5-security-administrator.md) is independently outstanding.

**Hosted acceptance evidence still needed**

- The DBA and security reviewer must verify the actual TLS peer and login, membership and ADMIN OPTION, TEMP and CREATE denial, direct and inherited protected reads, table privileges, all RLS flags and policies, PUBLIC execution, function owners and definer paths. Run the [two independent checks](DATABASE_SECURITY_MONITORING.md) only in approved reader contexts. Document each violation and block the affected gate pending approved correction and fresh verification.
- QA must record registration, OTP receipt and verification, login, logout, recovery, session revocation, deletion and booking privacy under isolated identities. Exercise tenant, owner and administrator permissions, search, filters, pagination, bookings, moderation and support.
- Mail and storage owners must prove sender isolation, certificate verification, timeout and retry handling, delivery to the approved sink, shared durable uploads, authorized and forbidden reads, restore and orphan cleanup. SRE must demonstrate distributed counters across instances and restarts, database failures and cleanup.

All items above are **not tested on staging**. Require authorized target and scope before any connection, then start read-only. Never infer a staging destination from a configured application.

## Phase 2 owner handoff · 12 December 2026

**F-05 high · BLOCKED.** The requester confirmed no new authorization. Review of both packaged forms found all 60 original and all 94 supplemental nested owner inputs empty. Neither the eleven unchanged reports, the restricted-role SQL, app and EAS configuration nor the workspace inventory supplied a written staging designation. No service was contacted. A role label does not identify an authorized operator.

| # | Required owner input | Status | Owner and evidence to provide |
| --- | --- | --- | --- |
| 1 | Dedicated Supabase staging project | NOT PROVIDED | Infrastructure owner signs the project reference and isolation review. |
| 2 | Staging database endpoint ID | NOT PROVIDED | DBA supplies endpoint reference, database, TLS peer and schema inventory. |
| 3 | Sanitized backup ID | NOT PROVIDED | Data custodian supplies encrypted reference, checkpoint and sanitization attestation. |
| 4 | Backup SHA-256 | NOT PROVIDED | Custodian supplies independently recorded archive digest. |
| 5 | Upload snapshot ID | NOT PROVIDED | Storage owner supplies paired immutable snapshot and checkpoint. |
| 6 | Upload snapshot SHA-256 | NOT PROVIDED | Storage owner supplies digest and per-file manifest. |
| 7 | Staging API origin | NOT PROVIDED | Platform owner confirms exact HTTPS origin and proxy route. |
| 8 | Staging frontend origin | NOT PROVIDED | Platform owner confirms exact HTTPS origin and CORS scope. |
| 9 | SMTP test sender | NOT PROVIDED | Mail owner supplies authorized sender and restricted delivery sink. |
| 10 | Restore authority | PENDING OWNER APPROVAL | DBA and storage owner sign both restore scopes, target and rollback authority. |
| 11 | Load-test window | PENDING OWNER APPROVAL | SRE signs UTC start, end, approved faults, operator and stop conditions. |
| 12 | Maximum concurrency | NOT PROVIDED | Infrastructure owner specifies concurrent-user ceiling. |
| 13 | Maximum requests per second | NOT PROVIDED | SRE specifies hard cap, expected mix and authentication allowance. |
| 14 | Database connection limit | NOT PROVIDED | DBA specifies usable ceiling across all instances and pools. |
| 15 | API latency budgets | NOT PROVIDED | Service owner sets p50, p95, p99 in milliseconds per journey. |
| 16 | Error-rate threshold | NOT PROVIDED | SRE specifies percentage, observation interval and 429 treatment. |
| 17 | RTO | NOT PROVIDED | Recovery owner specifies time to validated service restoration. |
| 18 | RPO | NOT PROVIDED | Data owner specifies permissible write loss measured in time. |
| 19 | Named infrastructure owner | NOT PROVIDED | Supply accountable individual and verifiable authority reference. |

**Next action** — complete the Phase 2 ZIP's `operations/owner-inputs.json` in the restricted review record. Provide non-secret identifiers, resource thresholds, scope and approval references only. Inventory, restore, plan, apply, fault injection and signing have distinct authorizations. Obtain the incident evidence in [F-01](CREDENTIAL_REMEDIATION.md) separately. Verify owner identity and project isolation before opening any connection. No staging result follows from the local SQL exercise below or from an account connection.

## Prior staging assessment

**High · BLOCKED · 12 December 2026**

Infrastructure owner coordinates the DBA, storage, security and SRE leads. No project has been designated and authorized for this exercise. Hosted execution stopped before connection, plan, restore, mail, storage access or load generation.

## Evidence and missing inputs

The verified review ZIP contains `operations/owner-inputs.json`, `operations/inventory.sql` and `operations/device-runs.csv`. Its supplied owner fields are unset. Prior account metadata discovery identified no authorized target. A configured project, a local environment file or a matching database name would not prove isolation or permission.

| Input or operation | Status | Authorized owner must supply or demonstrate |
| --- | --- | --- |
| Source and local controls | VERIFIED | [Delivery evidence](DELIVERY.md) links the pinned source, separate logins, disposable tests and read-only inventory. This status covers local controls only. |
| Isolated Supabase target | NOT PROVIDED | Infrastructure owner provides project reference, region, database name/version, direct or session endpoint reference, network isolation, allowed operators and proof it is separate from production. |
| Source and target | NOT PROVIDED | DBA provides original schema, migration ledger and hashes, table allowlist, extensions, destination emptiness and role/grant inventory. `public` to `findnearpg` is a proposed route only. |
| Sanitized database backup | NOT PROVIDED | Data custodian provides encrypted backup reference, creation UTC, consistency point, size, checksum and algorithm, sanitization review and decryption role. Remove credentials, sessions, live addresses and outbox effects. |
| Paired uploads | NOT PROVIDED | Storage owner provides immutable snapshot reference, matching consistency point, manifest digest, per-file checksums, sanitized document set and isolated source and target mount references. |
| Restoration and rollback | PENDING OWNER APPROVAL | Written database and storage restore permissions with target scope, writer freeze, abort authority, rollback owner, retention and reconciliation plan. |
| API and frontend | NOT PROVIDED | Platform supplies both exact staging HTTPS origins, proxy routes, ingress trust, DNS and certificate evidence, CORS and cookie policy. Production origin attestations are separately missing. |
| Mail | NOT PROVIDED | Mail owner supplies staging relay reference, verified sender, TLS policy, sink mailbox and recipient restrictions. No live user delivery. |
| Environment and roles | NOT PROVIDED | Security supplies non-secret references for separate database logins, auth key, SMTP, storage, trusted ingress, log sink and redaction review. Confirm staging mode, exact origins, explicit schema, absolute shared mount and disabled local inbox. |
| Load and failure testing | PENDING OWNER APPROVAL | SRE supplies written scope, UTC window, allowed faults, stop authority and independent observer. |
| Numeric limits and objectives | NOT PROVIDED | All [traffic limits, error and resource thresholds, RTO and RPO](LOAD_TEST_EVIDENCE.md), including maximum concurrency and RPS. |
| Hosted verification | BLOCKED | No database or storage operation, signed-client exercise, failover, restore or load run until the relevant prerequisites and approvals exist. |

## Admission procedure

1. Fill the non-secret form in a restricted change record. Attach additional fields missing from the form, including the upload digest, sender, staging secret references and full capacity table. Keep actual secrets in the approved secret manager.
2. Two reviewers compare the target reference and database identity with the provider inventory and the production exclusion list. Confirm outbound mail isolation, synthetic users, logging filters and that neither database nor storage points at production. Reject ambiguous, reused or shared targets.
3. Obtain separate written scopes for restoring the disposable copy, inspecting it, applying any proposed copy, performing fault/load tests and using signed builds. Inventory approval grants no mutation rights.
4. After restoration approval, follow [database and storage recovery](DATABASE_RECOVERY_EVIDENCE.md). Attach redacted evidence with operator, independent reviewer, UTC times, exact source hash and target reference. Stop if any identity, permission or snapshot differs.
