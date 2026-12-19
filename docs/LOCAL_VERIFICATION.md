# FindNearPG website verification · 17 December 2026

**GO for local website development and review. NO-GO for a public launch.**
The renter, owner and administrator sites share a working Fastify API. The
connected preview uses the new Supabase database and an empty catalogue.
Writable browser tests used separate disposable databases and upload folders.
The [setup guide](LOCAL_SETUP.md) covers profiles, commands, backups and recovery.

## Database and data

The authorized target was the healthy primary project in findnearpg Org,
Mumbai, PostgreSQL 17.12. There was no separate preview branch. The operator
did not designate a development or production tier. The initial inventory found
provider objects, zero application tables, zero Auth users and zero buckets.
The operator authorized schema setup. No real accounts or demo rows were added.

* Recreated the schema locally, rehearsed the hosted bootstrap with rollback,
  applied 001–015 and verified an empty migration rerun. The private schema
  contains 19 tables, 34 policies, 31 routines and 10 triggers. Only the three
  reference plans were populated. H3 and the SQL distance function work without PostGIS.
* Verified TLS, database roles, the object catalogue and the independent security
  monitor. The Data API rejected the private schema with HTTP 406. Runtime,
  service and monitoring credentials are separate. The initial database-wide
  TEMP grant to PUBLIC was removed after preserving provider login access.
* The final advisor review returned five informational RLS findings on internal
  tables with no client policy and 26 informational unused-index findings on
  the fresh database. No warning or error remained in those checks.
* Fastify still owns identities, cookies, email and Google sign-in. Supabase
  Auth settings were left unchanged. The server checks file permissions in
  PostgreSQL and stores image bytes in a private local directory. No Storage
  buckets or storage grants were created. Back up the files with the database.
* Restored a disposable PostgreSQL 15 fixture to a separate database. All 19
  table counts and eight image hashes matched. Four approved listings were
  visible. Historical production accounts, listings, photos and bookings
  could not be verified or recovered. A legacy account and two document
  references remain isolated pending proof of ownership.

## Website evidence

Local logs are in the ignored `var/qa/audit-20261217-local/` directory. They
include earlier failures and subsequent runs. These are local engineering
checks and provide no hosted release certification.

| Check | Observed result |
| --- | --- |
| Connected preview | All three origins returned 200. Checked phone, tablet and desktop widths. No console errors or 5xx responses were observed in the smoke test. Health succeeded, plans returned three entries and search returned zero. Anonymous session and admin requests returned 401. The development inbox returned 404. |
| Install and build | Clean npm install, lint, TypeScript and production web export passed. npm audit reported zero known vulnerabilities at check time. The JavaScript and font budget passed. No configured server credential matched any of 113 exported website files. |
| Automated tests | All 17 script tests and 155 API tests passed. Coverage includes migrations, permission drift, account and role boundaries, access to other users’ data, upload checks and photo access. |
| Chromium | All 37 Playwright tests passed together after the shortlist fix. |
| Firefox | The original 36 tests passed together. The final shortlist retry and comparison checks passed separately. |
| WebKit | The second full run passed 35 of 36. The responsive check timed out waiting for page content and passed separately in 60 seconds. Both final shortlist checks passed separately. |
| Public website | Catalogue, sitemap and responsive image checks passed with and without JavaScript. Guest interactions passed in all three browsers. A cancelled image request and a desktop screenshot mismatch occurred on earlier runs. Five repeated desktop captures matched. The separate render run passed across 320, 720 and 1440 px with delayed-font checks. |
| External identity and email | Google initiation and SMTP connection verification succeeded. The browser suite used isolated signed admin challenges and simulated OAuth cancellation. No real consent flow, administrator session or email delivery was verified. |

The browser suite exercised signup, verification, account recovery, logout,
separate portal sessions, keyboard navigation, automated accessibility checks,
location denial and retry, search and filters, listing photos, saved items,
owner editing and upload, moderation, visit requests, completion, reviews,
support and account deletion. It does not establish full WCAG compliance.

## Follow-up Google callback checks

Google rejected the owner subdomain when registering local redirects. All three
websites now request `http://localhost:3000/auth/sign-in` and the server returns
the browser to its initiating portal. The connected preview used the intended
web client. Tested cancellation routing for all three origins. All 17 Google
API tests passed, including rejection of tampered portal hints. Both focused
browser tests passed in Chromium, Firefox and WebKit. API type checking, lint
on the changed files and the web export budget passed. These targeted runs
followed the full suites reported above. Real Google consent remains unverified.

## Lighthouse on the local public website

The repository's regression check passed. Each row is the median of three
simulated browser runs using the read-only test server. The seeded search
page had a deliberate noindex directive. These results describe the local
fixture only. The connected preview has no listings and no public indexing.

| Route and browser profile | Performance | Accessibility | Best practices | SEO | Largest contentful paint | Layout shift |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home, phone | 100 | 100 | 100 | 100 | 1.28 s | 0 |
| Home, desktop | 100 | 100 | 100 | 100 | 0.51 s | 0.036 |
| Search, phone | 100 | 100 | 100 | 66 | 1.38 s | 0 |
| Search, desktop | 100 | 100 | 100 | 66 | 0.61 s | 0 |

## Changes and boundaries

* `apps/api/db` and `apps/api/scripts` contain migration 015, updated security
  expectations, schema verification and local seed safeguards. The migration
  pins eight function paths and preserves the combined account visibility rule.
* `apps/api/src` and `apps/api/test` cover the restricted preview, server-only
  admin challenge, role checks, mail boundaries and private local photo storage.
* The shared web screens under `apps/mobile` received sign-in, recovery and
  shortlist fixes before the scope narrowed to websites. The shortlist waits
  for a successful read and offers retry before allowing a write. No further
  app changes were made after the scope change.
* `scripts/serve-web.mjs`, `scripts/rehearse-restore.mjs`, `e2e/product.spec.ts`,
  the verification workflow, environment example and root scripts separate
  test and connected profiles. The verification workflow uses isolated files.
  `scripts/public-catalogue.mts` reuses the existing renderer from Git history.
  `scripts/serve-release-qa.mjs` serves public HTML and metadata from the
  disposable API. It is a local test adapter and cannot publish a site.
* The starting checkout already contained uncommitted changes, including
  removed hosting files. They were preserved. The protected local checkpoint
  includes the starting source, patch and environment backups. The 42-file
  change list is in `%LOCALAPPDATA%\FindNearPG\audit-20261217-local\changed-final.txt`.
  The audit branch
  is `audit/local-supabase-20261217`, based on `3f951de`. No commit, push,
  workflow run or deployment was made. No Cloudflare resource was accessed.

Before public use, provision the intended administrator through a verified
process, check real Google callbacks and inbox delivery, arrange durable private
file storage and rehearse paired backups. Resolve the historical credential
finding in [the incident record](CREDENTIAL_REMEDIATION.md) through provider
evidence or revoke the old credential if it is still active. No history was
rewritten. Review hosting, DNS, runtime secrets and deployment permissions in
a separately authorized phase.
