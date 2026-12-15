# Phase 3 change impact and independent review

**12 December 2026 · NOT READY FOR PRODUCTION**

The original source was `c4386b8d2acb7565c38ac334f170b4bd32b2b13c`. Documentation HEAD `71f0a1941932fd7921ebe68f1f5999ffc4e08919` changes only AUDIT, DELIVERY and RELEASE. The Phase 2 source manifest SHA-256 is `8b66a875e64ec6c15a956fe916ff12d678ffe860c74647b95920f4184ca3273d`. Phase 3 reuses that exact manifest. There is no new application revision or Git commit.

## Independent comparison

The three earlier archives passed CRC, sidecar and per-entry checks (222, 21 and 157 entries). The Phase 2 ZIP digest matched `1d23c63c279728c83681f03f2e2421ed3c31d345e68bab9c9624068fc9689430`. Each Phase 2 source file was checked against its SHA-256 and compared as a Git blob with the original source tree. Of the original 129 files, 126 are unchanged, three changed and none were deleted. One migration was added. All four changes match the corresponding workspace content after line-ending normalization. Test execution used a new directory populated solely from the verified ZIP source.

| Changed source | Observed behavior | Compatibility and remaining risk |
| --- | --- | --- |
| `apps/api/src/db.ts` | Startup examines roles reachable by membership, database TEMP and CREATE, schema creation, flags and application ownership. | Existing explicit runtime logins can now fail startup. Provision the database ACL with DBA review first. The single-login local development exception remains. No route, payload or session format changed. |
| `apps/api/test/reset-db.ts` | The fixture revokes PUBLIC TEMP immediately after creating its loopback test database. | Test setup only. Never use the reset command on an existing installation. A fresh hosted database requires separate provisioning. |
| `apps/api/test/api.test.ts` | Three tests added for DDL denial, privilege drift and index shape. | No earlier test removed. The suite now has 83 tests. Its direct privilege tests cover a subset of possible changes. |
| `apps/api/db/migrations/011_deletion_job_user_index.sql` | Adds a non-null partial btree index on the referencing user ID. | No column or response changes. A standard transactional index build blocks writers. A lock acquisition timeout does not cap total build time. See [F-14 measurements](LOAD_TEST_EVIDENCE.md). |

The package and lock manifests, mobile source and profiles, UI, API routes, configuration, supported schemas, original migrations 001–010, web scripts and Playwright tests match the original. All 79 web files from the new production export matched the retained original. No unrelated feature removal was found in the diff or observed in the 83 API/unit and 11 browser cases. Those checks do not prove every native or hosted path compatible.

## Operator and working-copy differences

- Phase 2 carries `runtime-inventory.sql` and `restrict-runtime-temp.sql` outside application source. They require manual execution. The ACL procedure concerns PUBLIC TEMP only. Its fingerprint does not certify identity, freeze role changes or validate app policies.
- Phase 3 introduces [a read-only access regression check](operations/phase3-access-regression.sql). Four deliberate privilege or RLS changes passed application startup but failed this check. [F-04 evidence](DATABASE_RECOVERY_EVIDENCE.md) describes scope and limits. There is no automatic enforcement of the additional check in the candidate.
- The three pre-existing edits to `.env.example`, `scripts/serve-web.mjs` and `apps/mobile/tsconfig.json` remain outside the tested source. Their byte digests and the prior archives and sidecars are checked against the Phase 3 intake. Working reports were extended without discarding the earlier record. Use the top-level package reports for this assessment. The source subtree preserves historical documentation.
- The Phase 3 evidence is local. No named staging project, restored customer data, production endpoint, signed binary, physical-device result, provider remediation or operational authorization is asserted.
