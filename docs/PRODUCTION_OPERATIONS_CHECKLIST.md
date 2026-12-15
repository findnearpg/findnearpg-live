# Production operations and monitoring · F-16

## Phase 5 operational intake · 12 December 2026

**F-16 · BLOCKED.** The twelve operations fields in the retained package are blank. No verified production monitoring configuration, alert route, support rota, incident owner, rollback authority or attestation was supplied. No service was contacted, no alert sent and no recurring job enabled. Local monitoring results remain [Phase 4 evidence](DATABASE_SECURITY_REGRESSION_RESULTS.md).

| Responsible role, named owner pending | Evidence needed before acceptance | Result |
| --- | --- | --- |
| SRE and DBA | API availability, database saturation and role drift, storage durability, backup completion, restoration and recovery alerts. Include rule IDs, thresholds and delivery receipts. | Unverified |
| Mail, application and security leads | SMTP failures, authentication anomalies, rate-limit events, security investigations and redaction controls. Include reviewed routing and acknowledgement. | Unverified |
| Incident, support and release leads | Named primary and backup coverage, escalation time and channels, support handover, controlled rollback, recovery authority and drill record. | Unverified |

Obtain signed operational evidence or separately authorized checks. Record scope, environment, UTC time, observer, receipt, acknowledgement, response and closure for each control. [Staging authorization](STAGING_INVENTORY.md) alone cannot establish production operation or release approval.

## Phase 2 · 12 December 2026 · F-16 medium and F-05 high

**BLOCKED.** The supplemental operations form has 12 blank fields. No attested alarm routing, support coverage, incident ownership, backup/restore monitors or deployment rollback authority was received. The requester confirmed that existing permissions have not changed. SRE, security, support and privacy roles below are required functions with no named appointees confirmed.

The restricted local API health check returned 200 after the ACL correction. Deliberate local privilege drift prevented startup verification as intended. Before a staged rollout, SRE must alert on repeated database-boundary startup failures, test routing and escalation without recording connection strings, and distinguish privilege denial from database outage. Do not restore broad privileges to silence an alert. No hosted health, monitoring, SMTP, storage or production action was taken.

## Required operational controls

**Medium · mandatory release gate · BLOCKED · 12 December 2026**

All production checks below are **NOT TESTED**. No service, alert destination, named operator or support coverage has been approved. Roles identify responsibilities only. Platform owners must supply existing attestations or authorize separate scoped verification before launch.

## Evidence required for each control

| Control | Responsible role | Required signal and acceptance exercise |
| --- | --- | --- |
| API availability | SRE | HTTPS and certificate monitoring, status codes and response latency. Correlate a synthetic journey with the expected backend and alert on unavailability. |
| Database availability | DBA | Verify both connection paths, certificate validation, pool queue and query health. Demonstrate connection failure detection and service recovery. |
| Authentication and sessions | API security | Monitor failure rates, lockouts, session expiry/revocation and password upgrade failures. Confirm abnormal patterns route to security without identifiers or submitted values. |
| OTP and SMTP | Mail operator | Check send latency, TLS, sender verification, delivery, bounce and retry backlog. Test valid, expired, replayed and failed delivery cases using approved sink recipients. |
| Storage | Storage owner | Alert on mount loss, failed uploads/reads, checksum drift, capacity and cleanup backlog. Verify authorized cross-host reads survive restart and failover. |
| Rate limits | API and SRE | Monitor 429s separately from store errors, active/expired buckets, cleanup duration, proxy attribution and lock waits. Verify consistent enforcement across instances and restarts. |
| Elevated errors | SRE | Compare status/route distributions with signed budgets. Inject an approved staging error, correlate request ID, verify page, acknowledgment and clear. |
| Database saturation | DBA | Monitor connection ceilings, queue delay, CPU, memory, locks, deadlocks, slow queries and disk. Prove warning and abort routing before load. |
| Backup completion | Backup operator | Track paired database and upload checkpoint, encryption, age, checksums, retention and missed runs. Alert on a missed or incomplete pair. |
| Restore readiness | Recovery lead | Monitor last successful independent restore and integrity comparison. Alert on overdue drill, failed validation or missed RTO/RPO. Document recovered deletion state. |
| Security events | Security lead | Monitor credential changes, unusual privilege or role changes, denied access, suspicious OTP activity and log exposure. Show restricted incident routing and evidence handling. |
| Incident escalation | Incident commander | Supply primary, secondary and escalation contacts, response expectations and coverage hours. Demonstrate an approved test page and fallback. |
| Support ownership | Support lead | Verify monitored intake, ticket routing, queues, escalation, customer updates and closure with a synthetic request. |
| Rollback | Release manager and DBA | Preserve a known-good artifact and paired state. Rehearse rollback including write freeze, delta reconciliation, validation and authority to reopen. |
| Privacy and deletion | Privacy and API leads | Track authenticated requests, pending jobs, retries, completion, overdue cases and erasure replay after restoration. Demonstrate auditability without personal details. |

## Application evidence and deployment checks

- `apps/api/src/routes/listings.ts` implements `/api/health` with a restricted database query. A fresh local preview returned `ok=true` and environment local. This route does not probe SMTP, storage, background work or alerting. Establish separate dependency checks and ingress readiness policy.
- `config.ts` requires separate nonlocal database logins, an absolute upload path, durable-storage acknowledgment, mail settings and HTTPS origins. Compare the approved API/frontend origins against `PUBLIC_API_URL`, `CORS_ORIGINS`, native `EXPO_PUBLIC_API_URL` and the web same-origin `/api` proxy. Verify DNS, certificate chain, trusted ingress, cookie propagation, security headers, compression and cache behavior. No actual production origin is asserted.
- `app.ts` produced a generic 500 with a correlated request ID in an isolated Fastify injection. Synthetic credentials, a test marker and request content did not appear in the captured response or logs. Verify proxy, APM, exception, queue and backup sinks separately. Exclude bodies, URL queries, credentials, OTPs, cookies, private paths and personal data. Restrict access and verify retention.
- `auth.ts` and the API cases cover legacy scrypt upgrade, invalid work factors, reset and revocation. The mail transport test requires STARTTLS and certificate verification with minimum TLS 1.2. There was no external delivery. Verify real delivery only to the approved staging sink.
- `rate-limit-store.ts` and migration 010 use HMAC bucket keys and atomic updates. Confirm all instances use the same approved key version, time policy, database and verified client-IP boundary. `server.ts` schedules rate cleanup and deletion retries. Monitor failures and job age independently.
- `UPLOAD_STORAGE_DURABLE` is a declaration. Require storage provisioning evidence, cross-host authorized read and unauthorized denial, coordinated recovery and deletion replay. `apps/api/scripts/reconcile-uploads.ts` requires a matching plan digest to quarantine. Evaluate only on a frozen disposable copy. Never schedule quarantine or purge against shared or production storage from this exercise.

## Close procedure

For each row attach the deployment or configuration reference, accountable operator, approved numeric trigger, dashboard and alert rule, UTC test timeline, redacted alert receipt, acknowledgment, recovery and independent review. Record playbook links and outstanding incidents. Staging simulations cannot prove production routing. Production observations require separate authority. No test alert, production access or deployment occurred.
