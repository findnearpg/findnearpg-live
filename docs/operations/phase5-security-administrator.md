# A · Security administrator record

**Unsigned template · All response cells are missing at intake · F-01 blocked**

Candidate source SHA-256 `6f10a8e24b322af10a79fa2f220ebfe78f835374acad2b56fab67c796ebc93d8`

Phase 4 ZIP SHA-256 `d0bb971d5d88246439ad8c0eea7a2b4915f9a9c3aefd4b72b39cebe69d1cabba`

The incident concerns an earlier exposed credential. The candidate digest identifies the release review. Identify the affected Supabase project and principal independently.

## Return through the restricted incident process

Complete a private copy or supply equivalent signed evidence. Reference approved evidence by non-secret ID. Keep all credentials, credential contents, connection strings, provider logs and recovery snapshots out of this form and the repository. Return only the signed record reference or an approved redacted copy. No verification through an old credential is authorized here.

| ID | Required evidence | Owner response or reference |
| --- | --- | --- |
| A01 | Incident reference, authorized security administrator identity or role, authority record, signing time in UTC and verifiable signature or signed decision reference | |
| A02 | Affected Supabase project reference, principal reference, affected routes and independently verified scope | |
| A03 | Administrator confirmation of completed rotation, UTC timestamp and provider event reference for that project and principal | |
| A04 | Separate confirmation of revocation of the historical version, effective time, provider invalidation reference, retired sessions and updated consumers | |
| A05 | Independent old-version rejection evidence. Give approved procedure, route, UTC time, reviewer identity, matching provider evidence and authentication outcome. Include replacement health evidence by reference only | |
| A06 | Provider access-log investigation. Give reviewed interval, systems and routes, findings, coverage gaps, impact, outstanding actions and review sign-off | |
| A07 | Affected copies and custodian dispositions for worktrees, clones, forks, mirrors, caches, CI artifacts, bundles and backups. Record retention and gaps | |
| A08 | Explicit security decision on targeted remediation under the [documented procedure](../CREDENTIAL_REMEDIATION.md). Name the authorized repository, affected objects, allowed steps, exclusions, operator, permitted window and incident, retention and repository-owner approvals | |
| A09 | Restricted recovery snapshot reference, restore verification and instructions for preserving refs and uncommitted changes before cleanup. Record the independent reviewer and stop conditions | |

## Decision boundaries

- A timeout, certificate failure, network denial, replacement success alone or changed local configuration cannot establish old-version rejection. Missing independent rejection evidence keeps F-01 blocked. The authorized administrator owns provider operations.
- The historical local references are blob `56702fbdab42a5d084d0dc310bda7a203df3d780` and tree `1e3dbf937f8bc547e32a8f02740af761a98b10d9`. Revalidate reachability and recovery scope immediately before any separately approved cleanup. Stop if scope changes. Never distribute an object store for review.
- Record approval or refusal specifically for the proposed cleanup. An incident record alone grants no cleanup authority. After an authorized change, require recovery comparison, redacted rescans of tracked and staged files, refs, reflogs and all objects, affected-copy dispositions and independent closure. These are later results.
- This record alone grants no staging, production, release or publication rights.
