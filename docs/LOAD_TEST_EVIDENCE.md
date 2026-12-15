# Load, failover and recovery evidence

## Phase 5 performance admission · 12 December 2026

**Hosted load and recovery blocked.** The 26 capacity fields in the retained worksheet are empty. No signed window with timezone, permitted faults, numerical budgets, target allowlist or named stop authority is available. No hosted traffic, load generation, failover or recovery test ran. The platform owner and SRE must supply [B16–B22](operations/phase5-infrastructure-owner.md) and authorize each operation.

**F-14 · DBA approval outstanding.** Static review confirmed migration `011_deletion_job_user_index.sql` still defines the non-null partial index on `account_deletion_jobs.user_id` with a three-second local lock timeout. Its file SHA-256 is `e2fad68055d223326620bd61b1a6dbf904a52a8e3f7de961a3ed9a058fde8315`. Retain it for representative staging evaluation. Prior synthetic lookup and parent deletion improvements accompanied 13.6–18.0% more linked insertion time and 36.3–40.6% more linked WAL. No production estimate or staging acceptance follows.

The DBA needs matched query plans, data distribution, lookup and parent deletion times, linked insertion cost, WAL bytes, index size and overall write overhead. SRE must record concurrency, authentication throughput, RPS, API p50/p95/p99, errors, database connections and saturation, CPU, memory, uploads, rate limits and multi-instance behavior. Measure paired database and storage recovery against approved RTO and RPO. Stop immediately on any breach, out-of-window run, identity change or loss of telemetry. No default thresholds have been selected.

## Phase 3 independent index comparison · 12 December 2026

**F-14 low · retain migration 011 for authorized staging review.** This is a local PostgreSQL 15.20 experiment. Hosted performance, RTO and RPO are **BLOCKED**. No production requests or hosted load were generated.

### Design

The trial used the migrated application tables, real FK triggers and 2,000 synthetic parent users. Each case had 40,000 deletion jobs and both pending and completed states. The sparse distribution had two non-null user IDs. The second had 10,000 linked rows. Deleting the chosen parent unlinked two or six rows respectively. Both distributions are synthetic and neither is an estimate of the actual queue.

Three rounds rotated the order of no supporting index, the exact 011 partial btree and a full btree. Each variant used fresh table storage and ANALYZE. Each round discarded one warm-up and retained six observations per operation. Medians below use 18 observations per cell. EXPLAIN ANALYZE with buffers and WAL used a generic parameterized equality lookup, parent DELETE and alternating batches of 1,000 linked or unlinked inserts. Inserts and deletes rolled back to savepoints. The enclosing transaction restored the empty fixture and original index. Full observations are in `evidence/index-trials.json`.

| Linked jobs | Index | Equality plan | Lookup ms | Shared blocks | Parent delete ms | FK trigger ms | Index bytes |
| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 2 | None | Sequential | 3.310 | 413 | 3.5985 | 3.3815 | 0 |
| 2 | Partial | Index | 0.020 | 2 | 0.2670 | 0.0685 | 16,384 |
| 2 | Full | Index | 0.020 | 3 | 0.2700 | 0.0710 | 294,912 |
| 10,000 | None | Sequential | 3.367 | 433 | 3.7550 | 3.5295 | 0 |
| 10,000 | Partial | Bitmap heap | 0.033 | 5 | 0.2865 | 0.1000 | 155,648 |
| 10,000 | Full | Bitmap heap | 0.049 | 5 | 0.3555 | 0.1245 | 360,448 |

The partial predicate includes any non-null user ID regardless of job status. Equality on a referenced parent cannot match a null key. Parent deletion retained the jobs, set the expected keys to null and restored links on rollback. The transaction-local index scan counter increased during **36 of 36 measured parent deletes** with the partial index and 36 of 36 with the full index. Only the DELETE was between the two counter reads. This directly tests FK use in these fixtures. Lookup block counts are hits plus reads. Status-only retries, null searches and execution on other distributions have no demonstrated benefit.

### Write cost per 1,000 rows

| Linked jobs | Index | Linked insert ms | Unlinked insert ms | Linked WAL bytes | Unlinked WAL bytes |
| ---: | --- | ---: | ---: | ---: | ---: |
| 2 | None | 13.5300 | 5.4725 | 202,280 | 186,080 |
| 2 | Partial | 15.9715 | 5.5470 | 284,374 | 186,080 |
| 2 | Full | 16.0215 | 7.1805 | 279,629 | 250,806 |
| 10,000 | None | 13.0675 | 5.4185 | 202,156 | 186,123 |
| 10,000 | Partial | 14.8470 | 5.4645 | 275,560 | 186,123 |
| 10,000 | Full | 15.5865 | 6.9555 | 275,700 | 250,925 |

The partial index added **18.0% and 13.6%** to median linked insertion time and **40.6% and 36.3%** to reported linked write-ahead log bytes. Unlinked WAL was unchanged in both comparisons. These counters describe measured execution plans, not total server I/O.

Phase 2's 59% difference came from 5,000-row batches on temporary copies lacking full FK work and normal WAL. It is not directly comparable to these 1,000-row trials. The new observations include different overheads, warmed buffers and rolled-back operations on one Windows host. They exclude durable commit latency under concurrent service traffic. No single percentage should be used as a capacity forecast.

**DBA decision required** — retain the partial predicate for the next approved rehearsal. It supported both FK workloads, used less space than the full option and avoided indexing unlinked rows. Verify actual distribution, update churn, write latency, WAL, autovacuum and build duration under approved conditions. A write lock forced the runner to time out safely in the [migration trial](DATABASE_RECOVERY_EVIDENCE.md). A three-second acquisition timeout does not limit build duration. Require a reviewed pause before application.

## Retained Phase 2 measurements

## Phase 2 · 12 December 2026 · F-14 low

**Local comparison completed. Hosted performance and recovery remain BLOCKED.** The DBA reviewed migration 008 and `account-deletion.ts`. The parent deletion updates linked jobs through ON DELETE SET NULL. Status reads use the primary key and retries filter by status and creation time. The new index targets the foreign-key action only.

On PostgreSQL 15.20 the disposable comparison used 30,000 synthetic jobs, one linked and the rest unlinked. Each variant started with fresh table storage and the same distribution. EXPLAIN ANALYZE with buffers measured one warm-up and seven timed operations per variant. Inserts and deletes were reverted. This model deliberately exercises a mostly unlinked queue. Its distribution is unverified on staging.

| Index strategy | Lookup plan | Median lookup ms | Median parent delete ms | Median FK trigger ms | Index bytes before trials |
| --- | --- | ---: | ---: | ---: | ---: |
| Existing primary key only | Sequential scan | 4.213 | 5.378 | 4.520 | 0 additional |
| `user_id IS NOT NULL` | Index scan | 0.012 | 0.208 | 0.069 | 16,384 |
| Full user_id | Index scan | 0.019 | 0.246 | 0.081 | 229,376 |

The partial index in migration 011 excludes unlinked records. [PostgreSQL partial-index documentation](https://www.postgresql.org/docs/15/indexes-partial.html) explains predicate matching. The tested equality plan used the partial index. The first exploratory comparison reused table storage, so the isolated results above supersede it.

A separate write trial alternated baseline and partial-index creation on fresh temporary copies. Each inserted 5,000 prepared IDs. Two warm-ups and ten measured pairs per distribution gave linked medians of 15.7975 ms without the index and 25.0935 ms with it, approximately **59% more time**. Unlinked medians were 16.211 and 15.9455 ms, too close to support a savings claim. These temporary tables omit normal WAL and FK triggers. See `evidence/write-pairs.json` and `evidence/isolated-benchmark.json` in the new package. No production improvement is inferred.

**Next gate** — the DBA and SRE must measure the real linked fraction, write and unlink mix, build lock duration, WAL and p95 under signed staging limits before adopting 011. No hosted duration, capacity, RTO or RPO result exists. The requester confirmed that no new authorization was supplied.

## Prior load and recovery plan

**12 December 2026 · BLOCKED · No hosted traffic generated**

SRE owns execution and abort authority. Infrastructure, database, storage and API owners supply budgets. Independent QA reviews results. F-05 high, F-08/F-12/F-13/F-15/F-16 medium, F-14 low.

## Owner input register

| Required input with units | Approved value |
| --- | --- |
| Target reference, endpoints, UTC window, duration, ramp, hold and cooldown | NOT PROVIDED |
| Peak concurrent users and maximum authorized connections from the load generator | NOT PROVIDED |
| Expected and maximum authorized requests/second, endpoint mix, retry policy | NOT PROVIDED |
| Authentication requests/minute, OTP allowance, legacy-login share, upload mix | NOT PROVIDED |
| Database connection ceiling, pool allocation and saturation stop point | NOT PROVIDED |
| API p50, p95 and p99 by journey in milliseconds | NOT PROVIDED |
| Allowed error percentage, measurement window, treatment of expected 429s | NOT PROVIDED |
| CPU limit, memory ceiling, storage capacity/latency and upload throughput in bytes/second | NOT PROVIDED |
| Allowed faults, stop thresholds and independent operator approval | PENDING OWNER APPROVAL |
| RTO and RPO with units and measurement definitions | NOT PROVIDED |

**Actual hosted run** — NOT TESTED. No start/end times, duration, load curve, latency samples, utilization, failover time or attributable loss exist. An application rate limit is not traffic authorization.

## What the local results show

- Fresh tests exercised strict scrypt parameter parsing and legacy upgrades, single-use concurrent OTP redemption, shared store counters, locked-bucket cleanup, role workflows and moderation/support pagination beyond 100 records.
- [Earlier measurements](DELIVERY.md) at ten concurrent local requests gave p95 of 871 ms for current hashes and 1,239 ms for legacy upgrades. Only 20 samples per path were observed at that level. No production sizing or approval follows.
- Earlier two-process tests retained 429 across a restart, returned generic 500 on counter-store failure and resumed limiting after recovery. Two callers received unique counts 1–64. Bounded cleanup skipped a locked expired row and preserved active counters. These were same-host tests.
- Earlier uploads were readable across processes and after local restoration. A snapshot retained a subsequently deleted file. Apply the erasure ledger before recovered storage is exposed. No independent host or volume loss was tested.
- Earlier synthetic plans used the six migration 008 indexes, with measured bulk insert overhead of 24.4–61.2% in temporary copies. The new catalog check found no leading index for deletion jobs by user. Real distributions, queue growth and write costs remain unknown.

## Authorized staging protocol

1. Obtain the complete table above, [staging admission](STAGING_INVENTORY.md), redacted monitoring, alert recipients, recoverable snapshots and written failure scope. Pin a strict target allowlist and enforce hard concurrency and rate caps in the generator. Never redirect to production. Stop on identity drift or loss of telemetry.
2. Record configuration, instance count, pool totals and baseline resource use. Run functional probes first. Use isolated mail recipients and a representative sanitized data distribution. Validate failure controls and a manual stop before ramping.
3. Follow only the approved ramp, steady workload and cooldown. Mix discovery, filtered search, detail, booking and review, current and legacy sign-in, OTP, authorized uploads and large admin queues. Track attempts, successes, timeouts, deliberate throttles and unexpected errors separately. Reconcile page IDs for omissions and duplicates.
4. Compare shared counters across instances through the trusted proxy, restart a single instance, observe window expiry, cleanup lag, lock waits, contention and store failure. Check no counter reset, silent bypass or sensitive error. Test only authorized failures.
5. Capture interval histograms, CPU, memory, event-loop delay, active/waiting connections, storage throughput, query and WAL metrics. Review sanitized plans and buffers on the replica fixture. Compare read plans and insert/update/delete costs on matched disposable copies, including deletion-job lookup and parent deletion. No index changes on shared data.
6. Upload through one host, read through another with both permitted and denied principals, fail over and compare hashes. Restore the paired snapshot following [the recovery procedure](DATABASE_RECOVERY_EVIDENCE.md). Use timestamped synthetic acknowledgments to calculate the gap between the incident and latest consistent recovered write. Measure time to validated service restoration including role workflows and file checks.
7. **Stop immediately** on any approved threshold breach, unexpected destination, privacy error, data-integrity difference, uncontrolled retry or unapproved fault. Halt new traffic, protect acknowledged writes, alert the incident lead and preserve redacted telemetry. Require explicit approval before resuming.

Attach the signed workload, tool/version and configuration digest, UTC timeline, per-journey throughput, p50/p95/p99, errors, resource peaks, saturation points, query evidence, recovery and deletion reconciliation results. Acceptance requires every agreed limit and objective to be met, all discrepancies resolved and an independent reviewer recorded.
