# FindNearPG rollback and incident recovery

**VERIFIED** for an isolated migration reversal and a separate paired restore. **EXTERNALLY BLOCKED** for provider, mail, production data, deployment reversal and device acceptance. This procedure grants no production permission.

## Stop conditions and response

Stop a rollout on any credential exposure, role or data isolation failure, unexpected indexability, unexpected zero inventory, missing photos, unauthorized direct access, duplicate reservation, unexplained 5xx, delivery failure or breach of agreed latency and error limits. The release operator stops promotion and pages the incident lead, DBA and affected service owners. Record the UTC interval, deployment IDs, schema ledger and aggregate symptom counts. Restrict sensitive diagnostics. Protect new writes, preserve the current recovery point and reconcile unconfirmed changes by reading persisted state. Do not replay client submissions automatically.

## Choose the recovery path

1. **Site only.** With explicit authorization restore the last approved, compatible tenant, owner and admin Worker versions with their matching static asset snapshots. Verify JS, CSS, fonts and responsive image variants by digest. Recheck HTML cache rules and conditional requests. Leave private data uncached. Keep preview exclusion on all routes.
2. **API with schema 013.** Restore a known-good API built for ledger 013 with the same database profile. If none exists, isolate traffic during a reviewed forward fix or switch to a synchronized, separately verified environment. A Worker expecting 012 will reject 013 at startup. Restore compatible service bindings and current approved secrets. Never revive retired credentials.
3. **Before migration cutover.** Keep the original environment intact. If the replacement fails its gate, route back to the original matching API, database and file set only after confirming no accepted writes would be lost. Confirm scheduled jobs run once. Reconcile any change since capture before switching traffic.
4. **After accepted writes.** Freeze mutations under incident authority. Export and reconcile post-checkpoint writes, revoked sessions, moderation decisions, support actions, account deletions, reservations and object changes. Prefer a forward-compatible recovery. Never delete moderation history to downgrade a schema. Restoring a historical database without replaying erasures and session revocations could re-enable access or restore private data.
5. **TLS.** Keep valid certificates throughout rollback. For a previously enabled individual host, serve `HSTS_MAX_AGE=0` over valid HTTPS before removing the header. Previously pinned clients must reconnect. Do not remove HTTPS or redirect credentials to another authority.
6. **Mobile.** Halt phased distribution independently. Retain the previous compatible API contract and approved signer. Verify a corrective build on real devices and follow each store’s approved superseding-version process.

## Database and file drill

The DBA records the database version, extensions, role assignments, schema, ledger, retention settings, private object inventory and a common checkpoint while writes and scheduled mutations are quiescent. Encrypt database exports and file versions, store keys separately, restrict and audit access, retain an independent immutable copy under the approved retention policy. Record content hashes and timestamps. Provision a separate destination, restore roles, grants and files with public access denied. Recheck TEMP privileges independently. Run reader verification, compare all table fingerprints and file checksums, replay newer writes and deletions, then verify visible and private objects, identities and publication. Keep the source available for rollback. Expire recovery artifacts under the approved data policy.

For a local reproduction follow the isolated PostgreSQL job in [the workflow](../.github/workflows/cloudflare.yml) through `node scripts/rehearse-restore.mjs` before any browser writes. It requires the disposable browser database, local environment, separate runtime login, absolute fixture upload path and disposable flag. It creates its own restore database and compares all table fingerprints and file bytes. Never point seed or reset commands at a shared service.

The local evidence folder `var/qa/mission-20261216/` contains `restore-controls.log` and `rollback-013.log`. A 19-table, eight-file paired recovery took 3,513 ms with four visible demo properties. On a separate empty local database `rehearse-013.mjs` checked the condition blocking a reverse migration after an audit event, tested reverting the new functions, indexes, constraints and ledger in one transaction, compared the prior 012 manifest, rolled back and verified the 013 manifest again. This was a test of compatibility on a clean schema. No hosted recovery time or data-loss objective has been demonstrated.

## Exit criteria

Proposed targets for owner approval are at most 15 minutes of recoverable data loss and 60 minutes to restore service. Measure recovery point from the newest mutually consistent database and file checkpoint plus verified replay. Measure recovery time through verified reopening and alert recovery, including provisioning. Synthetic drill time alone cannot meet this gate.

Before resuming traffic, check TLS, noindex, health, anonymous inventory, private images, all three roles, existing and revoked sessions, one controlled reservation, notification and verification mail, active job processing, query latency and alarm recovery. Require incident lead and independent reviewer acceptance. Record root cause, impact, outstanding reconciliations and follow-up regression tests without user data.
