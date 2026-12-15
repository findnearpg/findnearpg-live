# Database security monitoring

**Phase 4 · Local one-shot verification exercised. Hosted schedule and alert delivery blocked pending approval.**

## Run in a dedicated job

Use a verified source tree, pinned dependencies, Node with `tsx` and an independently approved target. Keep credential injection inside an authorized secret manager. A separate account for each job allows independent revocation and attribution. The monitor and verifier use the same read-only catalog check. Neither script imports application configuration, reads dotenv files, requests a privileged session or runs remedial SQL.

| Job setting | Required source |
| --- | --- |
| `SECURITY_DATABASE_URL` | Secret reference for an isolated catalog reader only. Inject at run time. Never place a URL in the command line, files, ticket or logs. |
| `SECURITY_EXPECTED_HOST`, `SECURITY_EXPECTED_DATABASE` | Independently reviewed target record. Never derive these controls from the supplied URL. |
| `DATABASE_SCHEMA` | Explicit `findnearpg` or reviewed `public` profile. The private profile is required for the proposed hosted rehearsal. |
| `SECURITY_RUNTIME_ROLE`, `SECURITY_OWNER_ROLE`, `SECURITY_READER_ROLE` | Exact database role names from the approved inventory. Use the actual PostgreSQL role names, which can differ from a pooler connection username. |

Supply no app pool URLs, migration identity, provider tokens or client-side settings. The reader needs LOGIN, CONNECT and ordinary catalog visibility. Require no memberships, grant options, application objects, application data privileges, schema CREATE, database CREATE or TEMP, or privileged role flags. No application schema grant was needed on the private fixture. Set read-only defaults in the account provisioning plan. The commands request a read-only session and explicitly use a read-only transaction. Read-only settings alone do not constrain other clients with stolen credentials. Restrict network paths and account grants separately.

The CLI rejects URL query overrides, fragments, missing credentials, host/database mismatch and unverified remote TLS. Local tests use numeric loopback only. Remote support is limited to the existing certificate-validating Supabase direct/session configuration. Validate target, allowed network, port and TLS peer independently. No hosted endpoint has been tested. Do not use transaction pooling for this procedure.

From the verified source root, choose one invocation per job.

```sh
npm run --silent db:security:verify -- --json
npm run --silent db:security:monitor -- --json
npm run --silent db:security:monitor
```

## Interpret and route results

| Exit | Result | Mandatory handling |
| --- | --- | --- |
| 0 | `pass` | Validate version, operation, UTC time, approved profile, counts, no findings and job provenance. Persist an authenticated heartbeat. |
| 1 | `blocked` | Hold promotion, page security and the DBA, preserve evidence and follow the [control matrix](DATABASE_SECURITY_CONTROL_MATRIX.md). |
| 2 | `unavailable` | Hold promotion. Alert operations and security that verification is incomplete. Check target approval, connection, TLS, visibility, controls and runner health. |
| Other, timed out, malformed, absent or stale | Unknown | Fail closed and investigate the missing check. Never reuse the last pass. |

JSON v1 contains `operation`, `detectedAt` in UTC, `status` and `findings`. A complete match adds `matched` with schema, reference profile SHA-256 and object counts. The profile identifies the matched control set. The source manifest has a separate digest. Each finding gives severity, category, object, expected state, observed state and corrective guidance. The timestamp applies to the whole observation. Text mode renders the same information for an operator. Each drift finding is high severity. Unexpected object names use a stable digest prefix. ACLs, predicates and bodies use digests so that logs contain no SQL or row contents. Match unknown identifiers privately by hashing the JSON-encoded catalog key with SHA-256 and taking the first 16 hex digits.

Actual disposable observation from `evidence/blocked.json` in the Phase 4 package

```json
{"version":1,"operation":"verify","detectedAt":"2026-12-12T17:06:25.893Z","status":"blocked","findings":[{"severity":"high","category":"rls","object":"shortlists","expected":"enabled/normal","observed":"disabled/normal","remediation":"Restore the approved RLS enablement and force flags before admitting traffic."}]}
```

## Scheduling design awaiting owner approval

- Release engineering requires verification after migrations and before routing. Operations runs monitoring after restore, ACL, membership, provider or policy changes and at an owner-approved interval. Each invocation takes a new snapshot. Checks between snapshots can miss short-lived changes. Retain provider audit logging as a separate control.
- Operations must approve the runner, target allowlist, interval, hard job deadline, heartbeat expiry, escalation contacts and retention policy. Prevent overlapping executions per target. Disable shell tracing, environment capture, raw driver diagnostics and automatic retries against other targets. No values or alert destinations have been assumed.
- Record a trusted target reference, candidate digest, runner identity, exit code, UTC timestamp and sanitized result. Authenticate records outside the application database. Alert on missed runs as well as findings. Deduplicate repeated alerts by target, category and object while preserving history. Escalate possible exposure to the security administrator for impact review.
- In authorized staging, demonstrate a pass, drift alert, connection failure, lost heartbeat, acknowledgement and recovery with a new independent pass. Only the responsible incident and release owners may close an incident or reopen a gate. This monitor sends no messages, changes no ACLs and never automatically deploys or takes down a running service.
