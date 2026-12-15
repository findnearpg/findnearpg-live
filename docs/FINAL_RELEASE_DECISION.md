# FindNearPG final release decision

**Cloudflare update · 15 December 2026:** This review snapshot predates the direct `workers.dev` bootstrap recorded in [Cloudflare deployment](operations/CLOUDFLARE_BOOTSTRAP_2026-12-15.md). The bootstrap serves noindex site previews, while the API returns 503 until secrets are configured. It does not clear any release gate or change this decision.

See the [15 December 2026 local readiness recheck](PRODUCTION_READINESS_2026-12-15.md) for the current working tree's test, build, dependency and app identity results. The overall decision remains **NOT READY FOR PRODUCTION** until its external approval, signing, staging, device and operations gates are closed.

## Phase 5 decision · 12 December 2026

**NOT READY FOR PRODUCTION.** Candidate `6f10a8e24b32` remains unchanged. [Local verification](DELIVERY.md) confirmed archive integrity. **0 of 2 signed approval records were supplied.** No staging or production environment was accepted for this review.

| Decision | Evidence and consequence |
| --- | --- |
| Security administrator A | Absent. Historical revocation, independent rejection, access review and targeted Git remediation remain blocked. |
| Infrastructure owner B | Absent. No authorized staging identity, snapshot pair, operation scope, time window, numeric limits or recovery objectives. No connection or hosted operation occurred. |
| Release gates | Migration, rollback, hosted RLS and privileges, authentication and SMTP, shared storage, distributed limits, index evaluation, performance and recovery have no new hosted results. Signed mobile candidates, 320 physical accessibility cases, operational monitoring, support ownership and independent release approval remain open. |

**Next authorized action.** Route the [two separate requests](PHASE5_OWNER_HANDOFF.md) to the security administrator and named infrastructure owner through the authorized review process. Return only signed non-secret records or verifiable references. Independently check both decisions and the exact scope before considering read-only staging inventory. No change, publication or release is approved.

## Phase 4 decision · 12 December 2026

**NOT READY FOR PRODUCTION.** Local candidate `6f10a8e24b32` closes the four demonstrated Phase 3 startup detection gaps on disposable PostgreSQL. Independent verification, read-only monitoring and startup denied all eight required drift cases. [107 tests passed](DATABASE_SECURITY_REGRESSION_RESULTS.md). The [evidence package](DELIVERY.md) is a new source snapshot. There is no approved commit or permission to release.

| Scope | Decision and accountable owner |
| --- | --- |
| Locally verified | Engineering verified both catalog profiles, failure exits, recovery from synthetic changes, denied reader writes, migration ordering, 011 rollback/reapplication and real API health. |
| Staging verified | None. Infrastructure owner and DBA must authorize and identify the isolated target, sanitized existing-data copy, uploads and recovery point. F-05 and F-02 remain blocked. |
| Production verified | None. No provider log review, credential operation, hosted connection, deployment, push or submission was performed. |
| Blocked security and operations | F-01 remains high. Security must supply rotation, rejection and affected-copy evidence. DBA and SRE must prove actual TLS, role and RLS enforcement, mandatory promotion failure, hosted authentication and SMTP, durable shared storage, distributed limits, monitoring, incident escalation and support ownership. |
| Pending owner approval | DBA must review F-14 write cost under representative staging load. Service owners must approve load, recovery budgets, backup and rollback evidence. Release engineering must review the source and enforce the independent job on the target. |
| Not tested in Phase 4 | Signed Android and iOS candidates, physical TalkBack and VoiceOver, hosted load and failover, web export and browser suite. Native QA and release owners must produce candidate-specific results before approval. |

**Next authorized action.** Submit this local package for security and DBA review. Obtain signed non-secret [F-01 evidence](CREDENTIAL_REMEDIATION.md) and [isolated staging approval](STAGING_INVENTORY.md) from the respective owners. Verify both records before any hosted action. No external permission is inferred.

## Historical decisions

## Phase 3 decision · 12 December 2026

**NOT READY FOR PRODUCTION.** Independent local verification is complete for Phase 2 source `8b66a875e64e`. The Phase 3 package is a new evidence archive for the same source. No new application commit or hosted verification exists.

- **Locally verified.** All 83 API/unit and 11 browser cases passed. Workspace lint, types, dependency audit, production export and artifact comparisons passed. Synthetic recovery matched 19 tables and nine uploads. See [delivery](DELIVERY.md) and [candidate differences](PHASE3_COMPATIBILITY.md).
- **Security qualification.** Twenty denied operations behaved as expected. Four deliberate administrator changes escaped the application startup check. The independent [read-only regression](operations/phase3-access-regression.sql) caught all four. It requires explicit release and ongoing operational enforcement. F-04 remains a hosted security gate. [Database evidence](DATABASE_RECOVERY_EVIDENCE.md).
- **DBA recommendation.** Retain migration 011 for an authorized rehearsal. Parent deletes used its partial index. Linked insert time and WAL increased in the [local experiment](LOAD_TEST_EVIDENCE.md). No production capacity claim follows.
- **Still blocked.** Historical credential revocation, external copy review, signed staging authorization, sanitized existing-data migration and rollback, actual role/RLS and TLS evidence, hosted authentication and SMTP, distributed throttling, shared storage, approved load and recovery objectives, signed Android/iOS candidates, physical TalkBack/VoiceOver, production monitoring and support ownership, and independent release approval all remain outstanding.

**Next authorized action** — obtain signed non-secret evidence from the security administrator and infrastructure owner using [F-01 remediation](CREDENTIAL_REMEDIATION.md) and the [staging handoff](STAGING_INVENTORY.md). Keep provider operations blocked until the target and scope are independently verified. The [release runbook](RELEASE.md) governs later actions.

## Earlier release decisions

## Phase 2 decision · 12 December 2026

**NOT READY FOR PRODUCTION.** No new authorization was supplied. The 19 staging inputs include 17 items not provided and two awaiting owner approval. No external gate is verified. Neither candidate is approved for deployment.

The proposed uncommitted source `8b66a875e64e` is distinct from `c4386b8`. [Local verification](DELIVERY.md) passed 83 API and unit tests, API lint and typecheck. Runtime privilege enforcement and the deletion-job index were exercised locally, including failure and rollback cases. The earlier signed-device, hosted and operations gaps remain open. Existing-data migration and recovery objectives remain unverified.

**Next authorized step** — the security lead obtains the provider incident and revocation records. The infrastructure owner supplies the [staging form and scope](STAGING_INVENTORY.md). The DBA reviews the guarded ACL procedure and measured index trade-off. No execution against a hosted target may begin on the basis of a completed form alone.

[Updated finding register](AUDIT.md) · [Execution sequence](RELEASE.md) · [Evidence and source identifiers](DELIVERY.md)

## Baseline decision for c4386b8

**NOT READY FOR PRODUCTION** · 12 December 2026

The application passed its isolated regression checks. An exposed credential remains recoverable from Git, and its revocation has no provider evidence. Hosted recovery, effective permissions, production operations and signed-device behavior remain unverified. Release approval is withheld. No named approver, acceptance of residual risk or deployment authority has been recorded.

| Evidence scope | Decision |
| --- | --- |
| Locally verified | [Exact source and package](DELIVERY.md), clean install, lint, typecheck, 80/80 API and unit tests, 11/11 browser tests, production-mode web build and synthetic recovery. Dependency audit reported zero known vulnerabilities. |
| Staging verified | None. No authorized project, data pair, endpoint or traffic window. |
| Production verified | None. No production access, provider rotation or operational validation. |
| Pending owner approval | Privileged incident actions, sanitized restore, plan, apply, failure and capacity tests, signing, devices and operational checks require their own scope and evidence. |
| Not tested | Hosted migration and fallback, cross-host durability, real SMTP, provider role restrictions, production-scale performance, signed builds, physical accessibility and production alert delivery. |
| Blocked | All release activity until mandatory evidence and independent sign-off exist. |

## Prioritized release gates

The [finding register](AUDIT.md) records severity, affected files, root causes, status, owners, required action, acceptance criteria and limitations. The [release runbook](RELEASE.md) governs execution.

| Order | Findings | Current reason for hold | Evidence required to close |
| --- | --- | --- | --- |
| 1 | F-01, F-07 | One unreachable credential-bearing blob and one referencing tree remain. Remote exposure and revocation unknown. | Security and provider admin complete [rotation and copy investigation](CREDENTIAL_REMEDIATION.md), prove rejection, review access and rescan. |
| 2 | F-05 | No isolated environment or approved data pair. | Infrastructure owner confirms [staging inputs](STAGING_INVENTORY.md), including project, checksums, origins, secrets by reference, restore permissions and test scope. |
| 3 | F-02, F-03, F-04, F-11, F-14 | Existing-data rollback is untested. Temporary object creation was possible locally. One deletion-job FK lacks an index. | DBA, storage and privacy owners deliver [paired migration, rollback, deletion and privilege evidence](DATABASE_RECOVERY_EVIDENCE.md). Verify all role denials, TLS, data and upload integrity and assess deletion costs. |
| 4 | F-08, F-09, F-12, F-13, F-15 | No hosted authentication, email, queue, rate-limit, storage, capacity or recovery acceptance. | Service owners and SRE verify journeys across hosts and failures and meet [approved budgets](LOAD_TEST_EVIDENCE.md) during an authorized window. |
| 5 | F-06, F-10, F-18 | Debug-only Android output, no signed iOS candidate and no physical runs. | Mobile and QA verify [both signed candidates](MOBILE_RELEASE_EVIDENCE.md), disclosure review and [all device journeys](ACCESSIBILITY_TEST_RESULTS.md). |
| 6 | F-16, F-17 | Production operations, final change review and independent approval pending. | Operational owners prove [monitoring and support](PRODUCTION_OPERATIONS_CHECKLIST.md). Release engineering verifies a reviewed clean revision, lockfile, artifact hashes and signed decision. |

## Candidate and authority

Source `c4386b8d2acb7565c38ac334f170b4bd32b2b13c`, documentation HEAD `71f0a1941932fd7921ebe68f1f5999ffc4e08919`, lockfile SHA-256 `94d918f3cf37b49688fbef5bb1ccba578e54e29958f8f64ddd6ade0105a86b59`. No new candidate commit. The working tree includes the preserved prior changes and this review. Do not build or release it as the pinned source.

**Next authorized action** — the security lead opens the restricted incident and obtains provider-admin evidence. In parallel, the infrastructure owner can complete the non-secret inventory. Neither action grants permission to contact a database, build in the cloud or deploy. Resume execution only at the corresponding approved step. No checklist entry closes a gate without dated, independently reviewable evidence.
