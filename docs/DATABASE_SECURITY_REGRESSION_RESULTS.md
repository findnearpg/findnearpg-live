# Database security regression results

**12 December 2026 · Phase 4 · 6f10a8e24b32 · NOT READY FOR PRODUCTION**

## Provenance and scope

The Phase 3 ZIP SHA-256 matched `64a5885227a94a7cb80ad9967b9e6a6a6b05ccbf4e1d1527688309dcf98ea44d`. The isolated candidate uses its 130 source files with four changes and five additions. Source manifest SHA-256 is `6f10a8e24b322af10a79fa2f220ebfe78f835374acad2b56fab67c796ebc93d8`. No new Git commit exists. [Delivery](DELIVERY.md) identifies the scope and prior working changes.

The isolated Windows run used Node 24.14.1, npm 10.8.1, Vitest 5.1.2 and a disposable PostgreSQL 15.20 cluster bound to loopback. Fresh named databases provided private and public profiles, an independent migration rehearsal and an isolated resettable API test target. Only synthetic credentials and fixtures were used. The service and request login were distinct. Tests created and removed random disposable identities. A post-run catalog query found zero matching temporary roles.

## Results on the final candidate

| Check | Measured outcome |
| --- | --- |
| Clean installation from unchanged lock | `npm ci --no-fund --prefer-offline` added 794 packages, audited 798. Separate `npm audit --audit-level=low` reported zero known vulnerabilities. |
| Static checks | `npm run lint`, `npx --no-install eslint scripts e2e playwright.config.ts` and `npm run typecheck` exited 0. |
| API and unit tests | 107/107 passed in nine files, 0 failed, 0 skipped. 83 existing cases and 24 new database security tests. Final instrumented Vitest run took 61.45 s. |
| Secure inventory | Both profiles matched 19 RLS tables, 35 policies, 29 routines, 21 definers and ten triggers. Private and public startup checks passed. Separate root verify and monitor commands returned 0 on clean fixtures. |
| Independent SQL | Both [runtime inventory](operations/runtime-inventory.sql) and [access regression](operations/phase3-access-regression.sql) exited 0. Three reachable roles, no extra memberships, elevation, other logins, TEMP, CREATE or ownership. 48 usable indexes, zero FK gaps or unexpected definer paths. Hosted provider roles were absent. |
| Actual API process | Disabled shortlist RLS and unavailable database each exited 1 with category only, no listening message and no health response. Restored `/api/health` returned 200 and unknown route 404. The smoke probe initially used an unprefixed path and was corrected to the registered route. |
| Failure handling | Invalid input and wrong target returned 2 with `unavailable`. Reused login, extra reader membership and wrong runtime role were rejected. No tested error emitted the generated credential, URL or redaction sentinel. |
| Reader restrictions | Private reader without app grants received SQLSTATE `42501` for raw email and for schema GRANT outside the transaction. The same GRANT in the read-only wrapper failed with `25006`. Monitor passed afterward. |
| Ledger isolation | A reader with column SELECT alone could see no ledger rows under RLS. That trial grant was revoked. The independent catalog check uses no ledger SELECT. Startup caught a renamed migration and passed after exact restoration. |
| Migration order and reversal | Applied 001–011 to a new private copy. Ordered ledger sizes 11 → 10 → 10 → 11 → 11 over rollback, failed attempt, successful reapplication and replay. A writer lock raised `55P03` after 3,095 ms. All 18 content-table digests, including four synthetic job markers, matched across states. Two no-op migration runs succeeded. |

## Deliberate configuration changes

In every row the deployment command exited **1**, monitoring independently observed the same categories with exit **1**, and startup rejected the altered state. The test's `finally` block restored precisely the fixture change. The gate then exited **0** and startup passed. All tests apply one change at a time. The commands perform no repairs. D01–D08 are the eight required cases. The categories below are the observed distinct set for each case.

| Case | Isolated change | Categories | After restore |
| --- | --- | --- | --- |
| D01 | Direct login SELECT on email | `email_privacy`, `table_acl` | Pass |
| D02 | PUBLIC EXECUTE on review trigger function | `execute`, `public_execute` | Pass |
| D03 | ADMIN OPTION on runtime membership | `admin_option` | Pass |
| D04 | Disable shortlist RLS | `rls` | Pass |
| D05 | Give runtime group schema CREATE | `schema_acl`, `schema_create` | Pass |
| D06 | Add an unapproved definer | `definer`, `execute`, `public_execute`, `routine` | Pass |
| D07 | Add another group to the login | `role_membership`, `schema_acl` | Pass |
| D08 | Remove `shortlists_own` | `policy` | Pass |
| D09 | Inherited raw email SELECT | `email_privacy`, `table_acl` | Pass |
| D10 | PUBLIC raw email SELECT | `email_privacy`, `reader`, `table_acl` | Pass |
| D11 | API role EXECUTE on `fn_notify` | `execute` | Pass |
| D12 | Unsafe account deletion search path | `routine`, `search_path` | Pass |
| D13 | Same policy name, different predicate | `policy` | Pass |
| D14 | Direct rate-limit table read | `table_acl` | Pass |
| D15 | Disable user write guard | `trigger` | Pass |
| D16 | Change bookings function owner | `owner` | Pass |
| D17 | Grant database TEMP | `role_privilege` | Pass |
| D18 | Change administrator routine cost | `routine` | Pass |

A further test changed only the body of `fn_rate_limit_cleanup()`. Both commands returned 1 with `routine`, startup rejected it and the restored definition passed. The other five new cases cover positive behavior, reader denial, identity failures, redaction and ledger integrity. Several additional role flags and catalog variants were inspected in the secure state without deliberately granting every possible administrative capability.

## Safe repeat procedure

Use a fresh disposable cluster dedicated to this test run. Never point tests at an existing installation. Use an isolated extracted `source/` without live environment files. Provision synthetic, distinct loopback test URLs targeting only `findnearpg_test` with a setup login able to reset the fixture and a restricted request login using the approved memberships. The test runner **recreates** that database and uses transient cluster roles. Run `npm ci`, the checks above and `npm test`. For case-level output use `npm --workspace @findnearpg/api run test -- --disableConsoleIntercept --reporter=default`. Review only sanitized summaries. Destroy the disposable environment per local policy. See the [enforcement procedure](DATABASE_SECURITY_ENFORCEMENT.md) for separate deployment checks.

The Phase 4 ZIP carries sanitized results under `evidence/`. Earlier Phase 3 browser, web export, synthetic dump and upload recovery results remain historical. They were not rerun for this database-only change. No hosted database, provider roles, actual existing data, TLS endpoint, monitoring delivery, mobile build or physical device was tested.
