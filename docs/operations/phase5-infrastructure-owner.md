# B · Infrastructure owner record

**Unsigned template · All response cells are missing at intake · F-05 blocked**

Candidate source SHA-256 `6f10a8e24b322af10a79fa2f220ebfe78f835374acad2b56fab67c796ebc93d8`

Phase 4 ZIP SHA-256 `d0bb971d5d88246439ad8c0eea7a2b4915f9a9c3aefd4b72b39cebe69d1cabba`

Use the authorized change system. Supply a signed non-secret record or equivalent signed evidence by reference. Keep database URLs, private keys, tokens, raw backups, logs, customer data and secret values outside this form. A blank operation is outside scope. Use exact identities and units, with no inferred values from developer settings.

## Resource allowlist and authority

| ID | Required evidence | Owner response or reference |
| --- | --- | --- |
| B01 | Named accountable infrastructure owner, verified authority, change record, permitted operators, independent reviewer, signature reference, issue and expiry times | |
| B02 | Dedicated Supabase staging project reference, environment identity, region, network boundary and evidence excluding production and shared customer resources | |
| B03 | Approved database endpoint identity, database name and version, TLS peer and trust reference, source and target schemas, migration ledger and non-secret owner, service, runtime, verifier and monitor role references | |
| B04 | Exact staging API HTTPS origin and frontend HTTPS origin, ingress, proxy, DNS, TLS and CORS evidence | |
| B05 | Sanitized encrypted database backup ID, exact SHA-256, creation and consistency point in UTC, custodian, sanitization approval and authorized restore role | |
| B06 | Paired immutable upload snapshot ID, exact SHA-256, common consistency point, file manifest with per-file hashes and sanitization review | |
| B07 | Source and isolated destination storage references, mount or bucket boundary, access policy, proof of durability, writer freeze and deletion reconciliation reference | |
| B08 | Staging SMTP relay reference, verified sender, TLS policy, restricted recipient sink and proof that real delivery is excluded | |
| B09 | Staging service identities, synthetic test accounts by role, approved log destination, redaction and telemetry references, contact and interruption procedure | |

## Explicit operation decisions

For each line give approved, denied or deferred, affected resource IDs, exact permissions, operator, start and end with timezone, restrictions and signed decision reference. Approval to inspect never implies approval to write.

| ID | Decision required | Owner response or reference |
| --- | --- | --- |
| B10 | Read-only target identification, catalog and role inventory, end-to-end TLS checks and independent database security verification | |
| B11 | Database restore on the isolated target and separate storage restoration permission. Include destination state, backup validation, write freeze, rollback owner and abort authority | |
| B12 | Migration review and schema-copy plan only. Record the plan digest after planning. Retain the source unchanged | |
| B13 | Later application decision against the actual reviewed plan digest, target and rollback state. Require new explicit approval after the plan exists. Record any permission changes separately | |
| B14 | Rollback rehearsal and data reconciliation including new writes, erasures, paired files, sequences, identifiers and relationships | |
| B15 | Permitted authentication, mail, deletion, role journeys, shared storage and rate-limit exercises on synthetic identities. List disposable resources and allowed mutations | |
| B16 | DBA decision on representative index 011 evaluation. Specify datasets, allowed variants, measurement and reversal scope | |
| B17 | Load, restart, fault injection and recovery decisions per operation. List allowed faults, monitored resources, stop authority, rollback and recovery observers | |

## Numerical limits and time window

| ID | Required approved limit | Owner response or reference |
| --- | --- | --- |
| B18 | Permitted start and end times, timezone and UTC equivalents, maximum duration, test mix and warm-up | |
| B19 | Maximum concurrent users and maximum requests per second, authentication traffic cap, retry treatment and upload throughput ceiling in bytes per second | |
| B20 | Maximum database connections across instances and pools, reserved capacity, saturation stop criteria, CPU, memory and storage thresholds with units | |
| B21 | API p50, p95 and p99 latency budgets in milliseconds per journey, error-rate ceiling in percent, measurement interval and treatment of expected HTTP 429 responses | |
| B22 | Recovery time objective (RTO) and recovery point objective (RPO) with units, timing boundaries, success criteria and service and data owners | |

No numeric defaults are approved. Stop immediately on a breached limit, expired window, identity mismatch, security violation, unavailable telemetry or unapproved effect. Preserve evidence and acknowledged writes. Obtain a fresh decision before resuming. Production access, release, signing, physical devices and monitoring activation remain separately controlled.
