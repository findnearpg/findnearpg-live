# Historical database credential · F-01

## Phase 5 security administrator intake · 12 December 2026

**F-01 high · BLOCKED.** Approval A is absent. No signed reference, independently identified affected project or authorized administrator record was supplied. The retained Phase 4 worksheet has ten empty rotation fields. The earlier incident history does not establish a provider decision.

| Security administrator evidence | Current result |
| --- | --- |
| Rotation completion, provider event, UTC time and revocation | Missing. The historical value must still be treated as exposed. |
| Independent rejection, provider access-log interval, investigation and affected copies | Missing. A replacement credential or local configuration change cannot close this finding. |
| Targeted cleanup approval, controlled recovery and copy dispositions | Missing. No cleanup, object deletion, history rewrite or post-cleanup scan occurred. |

The earlier local investigation identified a historical unreachable blob and referencing tree. No credential was sought, tested or rotated in this review. The security administrator owns provider evidence. Complete [request A](operations/phase5-security-administrator.md) in the restricted incident process. Independent rejection remains mandatory. Verify recovery, retention and repository-owner authorization separately before any targeted work. No staging evidence can substitute for this decision.

## Phase 2 investigation · 12 December 2026

**F-01 high · BLOCKED.** The requester confirmed that no new authorization exists. The security lead and provider administrator have not supplied rotation time, responsible owner, rejection evidence, provider log findings or affected-copy dispositions. No login, rotation, provider inspection or repository cleanup was attempted.

An in-memory all-object scan and raw tree-reference check found the same one historical blob and one parent tree identified below. Neither appeared in refs, reflogs or index. At Phase 2 intake, 578 objects included 489 reachable objects and 89 unreachable objects (47 blobs and 42 trees). Strict full integrity verification passed. No second historical-value match was found in the 140 intake paths or objects. The local review covers one registered worktree. Remote clones, mirrors, CI caches, backups and access logs remain unverified.

### Proposed cleanup, pending incident approval

1. Preserve the Phase 2 package's `evidence/local-recovery-pointers.json`. It records 15 local ref tips by namespace, reachable commit ancestry, three distinct reflog commit IDs, HEAD and tree IDs. These are recovery pointers only. Before cleanup, a security custodian must separately preserve a sealed, access-controlled recovery snapshot including uncommitted work and verify a restricted restore. An object-store backup itself contains the exposed credential.
2. Rotate and independently verify revocation first. Obtain incident, retention and repository-owner approval naming affected copies and the exact blob and parent tree below. Repeat the reachability check immediately before action. Stop if either object becomes reachable or the status of other unreachable work changes.
3. For this unreachable-only case, construct a fresh isolated replacement from approved reachable commits using independent object storage, no shared alternates or hardlinks. Preserve separately reviewed local changes and required refs. Compare approved commit/tree IDs and working-file hashes, verify repository integrity and ensure both affected object IDs and all known-value matches are absent from the replacement. Do not copy the original object database into it.
4. Keep the original under controlled retention until authorized disposal. Have each external custodian attest to cleanup or documented retention. No indiscriminate prune, direct object deletion, reflog expiration or shared-history rewrite is authorized. A reachable remote occurrence requires its own reviewed recovery plan.

## Prior investigation and operator controls

**High · BLOCKED · 12 December 2026**

Security incident lead and provider database administrator. No provider event, rejection receipt, investigation closure or independent sign-off was supplied. Treat the old credential as exposed. No credential was used for authentication in this investigation.

## Evidence boundary

| Evidence | Local result |
| --- | --- |
| Object | Blob `56702fbdab42a5d084d0dc310bda7a203df3d780` contains a historical value for `SUPABASE_DB_PASSWORD`. One tree, `1e3dbf937f8bc547e32a8f02740af761a98b10d9`, references it as `.env.example`. Both remain locally recoverable. |
| Reachability | Neither object was reachable via local refs or reflogs. The blob was absent from the index. No associated commit was established. The current template is a separate file revision. |
| Scope at intake | Four commits, 175 trees and 376 blobs. Of 555 objects, 474 were reachable and 81 were outside refs, reflogs and index. Strict fsck reported 41 unreachable blobs and 40 trees. One registered worktree, one configured remote and no file-based object alternates. No fetch or remote inspection. |
| Documentation rescan | The subsequent local snapshot included 12 tree refs under `refs/codex`, one branch and two remote-tracking refs. Of 566 objects, 485 were reachable, including report snapshots. The same 81 objects remained unreachable. Neither the historical blob nor its parent tree was reachable. Matching 140 tracked and non-ignored paths plus all objects found no second copy of the known value. |
| Scans | Gitleaks 8.30.1 with full redaction returned zero detections on the clean 129-file export, local history with reflogs, staged changes (empty) and fresh web build. Defaults alone do not cover dangling objects. |
| Independent check | In-memory matching for the historical value, URL encoding, credentialed URLs, key formats and assignments examined all Git objects and 131 tracked paths at intake. Only the unreachable blob matched the historical value. Three reachable assignment hits (`2842f737`, `cb98cccb`, `ce590ba2`) and the working copy map to synthetic `apps/api/test/database-config.test.ts` cases. |
| Output safety | Only aggregate counts, rules, paths and object IDs left the comparison. Eleven local scanner/metadata JSON files checked at this point had zero matches for the raw, URL-encoded or base64 representation. No raw matches or Git patches belong in a ticket. |
| Exclusions | Ignored developer environments, external clones, forks, provider state, cached CI data, backups and offline archives remain unknown. A local negative scan does not establish where else the original template traveled. |

## Operator procedure and close criteria

1. **Contain and authorize.** Security opens a restricted incident, records the affected project and principal using verified control-plane metadata and determines the exposure interval. Preserve restricted evidence. Block distribution of Git object stores and review which users or systems could access the template. Never paste the object contents into an issue, terminal transcript, chat, build argument or report.
2. **Map consumers.** Inventory `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, direct and session-pooler settings, migration/restore jobs, API auth and mail workers, secret-store versions, CI/CD environments and developer overrides. Separately examine `APP_DATABASE_URL` and `APP_DATABASE_PASSWORD` for reuse. Verify distinct logins. Check backup clients and integrations for shared access. No database credential belongs in `EXPO_PUBLIC_*` or a mobile/web artifact.
3. **Investigate.** Review available provider authentication, pooler, grants/DDL, export and network logs for the interval. Record coverage gaps, anomalous access and impact. Have repository administrators check remote refs, PR mirrors, forks, object caches, bundles, developer copies, CI artifacts and backups using redacted controls. Record a disposition per copy and preserve required evidence under restricted access.
4. **Rotate only with provider authority.** Approve containment timing, service owners and a recovery path using a fresh credential. An authorized administrator rotates the affected principal in the verified project, updates only approved secret-store references, rolls dependent consumers and drains pre-rotation sessions and pools. Check other reused credentials separately. Do not restore the compromised value on rollback.
5. **Independent rejection check.** Prefer a provider-side revocation record and matching authentication audit event. Where a rejection test is authorized, the provider administrator uses an approved credential broker with the quarantined previous version on a fresh connection to the verified target. Disable payload logging, tracing and shell history capture. Check the replacement on a fresh connection through each affected route and confirm the old version specifically fails authentication. A timeout, TLS failure, stale pooled session, wrong host or access-list denial is inconclusive. Never retrieve the password from Git for this test. If safe access to the old version is unavailable, require independently reviewable provider invalidation evidence and leave rejection unverified until accepted.
6. **Close copies separately.** Security and repository owners approve retention and cleanup per copy after evidence preservation. Do not prune, rewrite history or force-push during this review. Repeat a fully redacted tracked, staged, history, reflog and complete object-store scan after authorized cleanup. A clean checkout alone cannot close F-01.

Record the incident reference, administrator role, project and principal references, UTC rotation time, provider event, independent rejection and replacement evidence, session drain, consumer checks, access review interval, copy dispositions, post-cleanup scan and independent reviewer. All external fields remain **NOT PROVIDED**. F-07 ignore rules reduce future accidental additions and do not revoke a credential.
