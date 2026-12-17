# Lighthouse and API performance

## Latest evidence • 17 December 2026

Use the [cold-run medians, individual scores and scope](MOBILE_100_PERFORMANCE_REPORT.md) for the current release. The earlier 84, 76 and 80 results below describe the pre-change build. Guest discovery no longer pays the full application startup cost. Session-aware and native flows retain the shared app. Cold navigation, first interaction and field responsiveness are separate tests.

### Deployment investigation

Read-only observations under `var/qa/acceptance-20261217/` reflect the deployed API **26d93802-9fb3-4374-b57d-78b73d5a4770** at 100% traffic, created 16 December 08:20:10 UTC. Cloudflare reported 262 ms Worker startup. That number excludes the full request path. `active-versions.json` and `attached.json` show the API bound to all three portals, environment production, schema findnearpg, distinct login identities on the same database origin, caching off, port 5432, eight upstream connections per attached configuration. No isolated staging deployment was identified.

| Bounded GET, 17 December 04:05:34–53 UTC | Status | Wall time | Response classification |
| --- | --- | ---: | --- |
| API health | 200 | 6,116 ms | Valid production health |
| API search across cities | 200 | 1,703 ms | Valid, total 0 |
| API search Bengaluru | 200 | 1,602 ms | Valid, total 0 |
| Renter portal API health | 200 | 5,601 ms | Valid production health |
| Renter portal API search across cities | 200 | 1,404 ms | Valid, total 0 |

Five valid API responses, zero observed errors. Each endpoint has a single observation. These are neither a latency distribution nor evidence of sustained stability. The 13 records in `preview.jsonl` include separate HTML, robots and sitemap checks. The expected preview sitemap 404 is outside the API sample. No reliability loop, mail send or simulated outage was run on production.

From 16 December 12:20 to 17 December 04:10 UTC, the Worker status aggregation contained 64 HTTP 200, two 401, two 503 and one 500. Three of 69 nonzero status events were 5xx (4.35%). Exclude 973 zero-status events from that denominator. This is a diagnostic sample, not an SLA. Both 503s were application responses on health and search. Two database-check events clustered at 12:26:51 UTC and a separate maintenance event occurred at 12:30:49 UTC. A targeted follow-up identified the previously unclassified 500 as POST `/api/auth/otp/request`. The Worker outcome was ok for the error responses. Neither the precise database rejection nor a mail-provider exception is established. Correlate protected database connection, permission, saturation and SMTP evidence with that version. See `provider-status.json`, `provider-stages.json`, `correlated.json`, `endpoints.json` and `confirmed-500.jsonl`.

### Changes and local measurements

Connection checks retain per-request isolation and only completed success is reused. Database verification now batches static transaction settings and catalog projections. Checked-out clients are discarded after failed verification. On the isolated fixture, a first verification went from 22 driver calls and 284 ms to 17 calls and 217 ms. A single run per build cannot establish speedup magnitude. Hashes matched on all four response comparisons.

| Warm Fastify injection, median of 11 after one warmup | Before | After | Final SQL calls |
| --- | ---: | ---: | ---: |
| Health | 3.13 ms | 2.60 ms | 5 |
| Populated search | 9.46 ms | 9.23 ms | 6 |
| Empty search | 7.98 ms | 6.85 ms | 6 |
| Detail | 9.37 ms | 7.34 ms | 6 |

These measurements in `db-before.log` and `db-after.log` exclude the network and hosted database. The public catalogue's former 3.5-second deadline was shorter than some measured cold requests. It now cancels at 12 seconds within the site proxy budget, retains client abort propagation through body consumption and rejects inconsistent successes. This covers a site timeout risk. It does not explain the direct API's earlier 503s. Retest the approved staging host under the [go-live procedure](PRODUCTION_GO_LIVE_CHECKLIST.md).

## Earlier evidence from the 2037604 release candidate

**FAILED** for the requested all-100 performance target. **VERIFIED** for the local measurements below. **EXTERNALLY BLOCKED** for deployed performance and field INP. The user-facing site and customer data were not changed.

[Mobile reports](../var/qa/mission-20261216/lighthouse-release/mobile.html) · [Desktop reports](../var/qa/mission-20261216/lighthouse-release/desktop.html) · [All samples](../var/qa/mission-20261216/lighthouse-release/summary.json) · [Trace and report checksums](../var/qa/mission-20261216/lighthouse-release/reports.sha256)

## Method

Lighthouse 13.8.0 with local Chrome 158, fresh headless browser profile per navigation, default mobile and desktop simulations. Five consecutive cold navigations per route and device, ten public routes, 100 navigations. The server was a loopback adapter running the site Worker handler with an isolated indexing-enabled renter origin and a separate local API with PostgreSQL 15 and demo photos. The final browser matrix completed before this batch. Delivery over localhost does not measure internet, Cloudflare edge cache, Images, Hyperdrive or hosted database latency. The previous three-run medians come from `var/qa/production-20261216/lighthouse-final/` and `lighthouse-public-info/`. Different host load, browser timing and concurrent homepage changes limit causal attribution.

The device indexes link to each HTML report, raw JSON and compressed JSON trace. Open traces in the browser Performance panel after decompressing. `scripts/lighthouse-report.mjs` independently checks route, HTTP status, form factor, metrics, scores, medians and nonempty traces before writing those indexes. Each metric is the median of its own five values. All timings are in milliseconds and CLS is unitless. Values are rounded for display. Mobile deletion has a raw median CLS of 0.049545, just below the 0.05 target. The five individual scores are performance. A is accessibility and BP is best practices. The earlier empty-search profile was absent.

| Route | Device | Previous | Five runs | Performance | A | BP | SEO | FCP | LCP | TBT | CLS | TTFB |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| listing-detail | mobile | 69 | 80, 82, 85, 80, 80 | 80 | 100 | 100 | 66 | 762 | 3175 | 524 | 0.000 | 458 |
| public-search | mobile | 66 | 76, 78, 71, 76, 77 | 76 | 100 | 100 | 66 | 759 | 3262 | 641 | 0.000 | 455 |
| populated-search | mobile | 68 | 80, 80, 82, 84, 82 | 82 | 100 | 100 | 66 | 759 | 2364 | 610 | 0.000 | 456 |
| locality-indiranagar | mobile | 68 | 80, 79, 82, 84, 80 | 80 | 100 | 100 | 66 | 758 | 2444 | 579 | 0.000 | 454 |
| home | mobile | 78 | 83, 88, 82, 84, 85 | 84 | 100 | 100 | 100 | 759 | 2409 | 500 | 0.023 | 455 |
| empty-search | mobile | — | 85, 86, 82, 83, 84 | 84 | 100 | 100 | 66 | 758 | 758 | 645 | 0.001 | 454 |
| support | mobile | 76 | 80, 81, 82, 82, 80 | 81 | 100 | 100 | 100 | 839 | 839 | 810 | 0.011 | 456 |
| legal-terms | mobile | 53 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 757 | 757 | 12 | 0.000 | 453 |
| legal-privacy | mobile | 57 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 757 | 757 | 26 | 0.000 | 454 |
| account-deletion | mobile | 59 | 93, 91, 90, 94, 92 | 92 | 100 | 100 | 100 | 758 | 758 | 344 | 0.050 | 454 |
| listing-detail | desktop | 97 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 66 | 220 | 677 | 14 | 0.000 | 126 |
| public-search | desktop | 97 | 99, 100, 100, 100, 100 | 100 | 100 | 100 | 66 | 218 | 677 | 25 | 0.001 | 126 |
| populated-search | desktop | 98 | 99, 99, 99, 99, 99 | 99 | 100 | 100 | 66 | 215 | 683 | 7 | 0.001 | 125 |
| locality-indiranagar | desktop | 98 | 99, 99, 99, 99, 99 | 99 | 100 | 100 | 66 | 214 | 678 | 5 | 0.001 | 125 |
| home | desktop | 99 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 224 | 509 | 5 | 0.000 | 125 |
| empty-search | desktop | — | 100, 100, 93, 100, 99 | 100 | 100 | 100 | 66 | 215 | 215 | 62 | 0.002 | 126 |
| support | desktop | 99 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 221 | 221 | 32 | 0.000 | 124 |
| legal-terms | desktop | 97 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 219 | 219 | 0 | 0.000 | 124 |
| legal-privacy | desktop | 97 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 222 | 222 | 0 | 0.000 | 124 |
| account-deletion | desktop | 97 | 100, 100, 100, 100, 100 | 100 | 100 | 100 | 100 | 217 | 217 | 1 | 0.000 | 124 |

## Target check

Among 20 route and device medians, 10 reached 100 for performance, 20 reached 100 for accessibility and 20 reached 100 for best practices. 10/10 eligible medians reached 100 SEO. Across individual runs, 100/100 reached 100 accessibility, 100/100 reached 100 best practices and 50/50 eligible samples reached 100 SEO.

| Strict target | Medians meeting target |
| --- | ---: |
| FCP below 1.2 s | 20/20 |
| LCP below 1.8 s | 15/20 |
| TBT below 100 ms | 12/20 |
| CLS below 0.05 | 20/20 |
| TTFB below 600 ms | 20/20 |
| Field INP below 200 ms | EXTERNALLY BLOCKED |

The release archive holds all 100 original reports, all 100 JSON records and all 100 compressed trace files. It is local and unsigned. The dashboard is intentionally excluded from public indexing.

Query, empty, demo and demo-only search pages deliberately exclude indexing. The SEO score on these pages is not an eligible production score. No request was treated differently for Lighthouse. The direct policy documents are the same for every browser and share all sections with the native app.

## Measurements and decisions

- `before-home.cpuprofile`, `before-search.cpuprofile` and `before-listing.cpuprofile` captured chromium CPU samples with a 4× CPU slowdown. Metro’s recursive factory function accounts for 485, 723 and 801 samples respectively. The `after-*.cpuprofile` files show 46, 206 and 186. Capture lengths and machine load differ. This is attribution evidence, not a normalized speedup. The inventory of the original entry contained the React DOM runtime and route initialization including common validation code.
- The production web transform defers module initialization until first use. Native transforms remain unchanged. The initial experiment in `cycle-one.log` gave single mobile scores of 76 home, 68 search and 69 listing. `lighthouse-final/` under this mission folder is a stopped intermediate cycle with five listing samples per device before the final export. It is excluded from release medians. `policies-cycle.log` records the separate direct-HTML experiment at 98 mobile Terms, 100 mobile Privacy and 100 for both desktop policies.
- Initial Brotli JavaScript fell from 366,761 to 365,004 bytes. The release has 32 exported web JS files. The two preloaded fonts total 88,124 bytes. WebP sources are 51,218, 103,410 and 207,748 bytes at 640, 960 and 1320 px. `budget-release.log` checks compressed variants. `catalogue-release.log` found one correctly sized first cover and zero extra first-page search requests in all four configurations.
- Direct Terms and Privacy pages no longer initialize the application. The support, deletion, account and discovery surfaces retain interactive functionality. Removing their app boot would remove search state, account-aware controls, notifications, location permissions, forms and visit actions. Converting those surfaces to smaller independent web components requires implementing and testing those interactions and session boundaries before retiring their current runtime. A wholesale framework rewrite was outside the preservation requirements.
- The first final mobile reports attribute 2,469 ms of script evaluation to home, 1,794 ms to search and 1,442 ms to detail. Style and layout took 417, 329 and 361 ms. Lighthouse reported 15, 11 and 11 long tasks and estimated 173, 174 and 191 KiB of initially unused JavaScript. The largest boot cost in each report was the Expo entry. Initially unused bytes include conditional features and cannot safely be deleted based on one navigation.
- A manual deploy request runs the full ten-route, five-sample matrix and checks every report. The regular CI smoke gate uses three cold samples on home and search with regression floors of 60 mobile and 90 desktop, 100 for accessibility and best practices, 100 for eligible home SEO and CLS at most 0.1. The release goal remains 100 on all eligible categories, FCP below 1,200, LCP below 1,800, TBT below 100, CLS below 0.05 and TTFB below 600. No browser interaction delay was substituted for field INP.

## API and PostgreSQL

A loopback harness used Fastify injection and actual database calls. It warmed each path once, measured eleven more requests and retained the response digest. SQL counts include transaction context. All four measured response hashes matched through every cycle. The startup security gate retained 22 calls. Worker-only connection probes were removed separately. Those probes are absent from this Node harness.

| Request | SQL calls before → after | Before ms | Initial change ms | No concurrent build ms | Final fixture ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Health | 5 → 5 | 5.75 | 5.66 | 4.78 | 2.67 |
| Populated search | 7 → 6 | 19.17 | 19.94 | 12.41 | 6.69 |
| Empty search | 7 → 6 | 14.62 | 14.68 | 10.46 | 5.34 |
| Detail | 9 → 6 | 17.16 | 29.24 | 15.72 | 7.81 |

See `before-db.log`, `after-db.log`, `db-isolated.log`, `db-release.log` and `results-verified.json`. The first combined detail measurement regressed during another build. The isolated repeat and release run were faster. The call count reduction is reproducible. The timing ratios are host-specific. Nonempty pages use a window count. An out-of-range page can require an extra count query to retain the correct total. Listing detail selects public fields, rooms, reviews and profile in one snapshot.

`plans.log` covers two simplified read-only predicates under the restricted role on a tiny fixture, with four anonymous visible listings. The catalogue predicate used the room property index and small sequential scans, with 0.634 ms execution and 7.552 ms planning. The public review predicate took 0.099 ms execution and 5.78 ms planning. The 51-index inventory includes both new queue indexes. These timings do not estimate production capacity. [Hosted evidence](FINAL_SECURITY_REPORT.md) still includes slow responses and unresolved historical 503s.

## Reproduction

Use the disposable seed and local adapter from [the deployment verification job](../.github/workflows/cloudflare.yml). The release matrix uses port 3318 and a fixture detail ID. Set `CHROME_PATH` to the installed Chrome executable. Choose a new private output directory and keep prior evidence intact.

```sh
node scripts/lighthouse-audit.mjs scripts/release-lighthouse.json var/qa/new-cold-runs 5
node scripts/check-lighthouse.mjs var/qa/new-cold-runs/summary.json --release
node scripts/lighthouse-report.mjs scripts/release-lighthouse.json var/qa/new-cold-runs var/qa/production-20261216/lighthouse-final/summary.json var/qa/production-20261216/lighthouse-public-info/summary.json
```

The checked-in manifest uses the isolated seed. Prior comparison files reside in the local QA archive. Omit the last two arguments of the report command when no comparison archive is available. Never direct a fixture or local account test at a hosted environment.
