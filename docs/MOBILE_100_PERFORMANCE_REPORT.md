# Mobile 100 performance report

17 December 2026 • Local production export, local Workers code and a loopback API with isolated demonstration inventory. Results cover anonymous routes. They do not predict signed-in costs, device startup, field INP or hosted latency.

## Result

**All 20 latest route and device medians meet the release targets.** Performance, accessibility and best practices each scored 100 in every median. The five indexable public information routes scored 100 for SEO. Search, demo listing and empty-result routes are deliberately noindex and retain their actual SEO scores as excluded values. Every latest median also met FCP <1,200 ms, LCP <1,800 ms, TBT <100 ms and CLS <0.05.

The latest 100 individual runs contain 89 performance scores of 100 and 11 lower individual scores; the 20 five-run medians are 100. A complete six-route round had a 99 home mobile median and TBT 134 ms. That round and its traces remain archived. A separate five-run repeat of home on both devices then produced a 100 mobile median (LCP 1,368 ms, TBT 83 ms) without a source change. Its five scores are shown in full below. The retest did not replace the earlier evidence. Across five measurement batches, 290 Lighthouse reports were checked against 870 HTML, JSON and trace files.

Previous candidate mobile medians were 84 for home, 76 for search and 80 for detail. Lighthouse 13.8.0 used five fresh Chrome profiles per sampled route and device, its default mobile simulation and desktop preset in headless Chrome 159 on Windows. All runs remain in the archive. Some earlier rounds overlapped local QA work on an 8 GB workstation. Later home and support rounds ran after other heavy jobs had stopped. Treat individual outliers as part of the evidence.

## Latest complete measurements

FCP, LCP, TBT and TTFB are milliseconds. CLS is unitless. Performance lists all five scores in capture order and then the median. A is accessibility and BP is best practices. The latest complete five-run group for each route is shown.

| Route | Device | Round | Performance runs | Median | A | BP | SEO | FCP | LCP | TBT | CLS | TTFB |
| --- | --- | ---: | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| home | mobile | 5 | 99 / 100 / 100 / 99 / 100 | 100 | 100 | 100 | 100 | 817 | 1368 | 83 | 0.0000 | 459 |
| home | desktop | 5 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 292 | 512 | 0 | 0.0362 | 126 |
| listing-detail | mobile | 2 | 100 / 99 / 100 / 100 / 99 | 100 | 100 | 100 | 66 excluded | 758 | 1656 | 27 | 0.0000 | 453 |
| listing-detail | desktop | 2 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 66 excluded | 217 | 387 | 0 | 0.0000 | 123 |
| public-search | mobile | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 66 excluded | 930 | 1373 | 3.5 | 0.0000 | 459 |
| public-search | desktop | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 66 excluded | 254 | 370 | 0 | 0.0000 | 132 |
| populated-search | mobile | 4 | 100 / 100 / 99 / 100 / 94 | 100 | 100 | 100 | 66 excluded | 938 | 1298 | 35.5 | 0.0000 | 455 |
| populated-search | desktop | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 66 excluded | 292 | 374 | 4.5 | 0.0000 | 182 |
| locality-indiranagar | mobile | 4 | 100 / 86 / 100 / 97 / 100 | 100 | 100 | 100 | 66 excluded | 1094 | 1387 | 87.5 | 0.0000 | 460 |
| locality-indiranagar | desktop | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 66 excluded | 252 | 370 | 0 | 0.0000 | 127 |
| empty-search | mobile | 4 | 100 / 100 / 100 / 99 / 100 | 100 | 100 | 100 | 63 excluded | 916 | 916 | 6 | 0.0000 | 453 |
| empty-search | desktop | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 63 excluded | 231 | 231 | 0 | 0.0000 | 123 |
| support | mobile | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 759 | 759 | 10 | 0.0000 | 453 |
| support | desktop | 4 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 215 | 215 | 0 | 0.0000 | 123 |
| legal-terms | mobile | 2 | 100 / 100 / 100 / 100 / 99 | 100 | 100 | 100 | 100 | 840 | 840 | 10.5 | 0.0000 | 453 |
| legal-terms | desktop | 2 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 223 | 223 | 0 | 0.0000 | 123 |
| legal-privacy | mobile | 2 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 809 | 809 | 35.5 | 0.0000 | 454 |
| legal-privacy | desktop | 2 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 221 | 221 | 0 | 0.0000 | 122 |
| account-deletion | mobile | 2 | 100 / 100 / 96 / 100 / 100 | 100 | 100 | 100 | 100 | 776 | 776 | 9.5 | 0.0000 | 453 |
| account-deletion | desktop | 2 | 100 / 100 / 100 / 100 / 100 | 100 | 100 | 100 | 100 | 222 | 222 | 0 | 0.0000 | 123 |

The release threshold applies to every eligible category and metric median. A separate strict check recalculates each median from all five samples and validates scores and timings against raw Lighthouse JSON. Demo listing, search and empty-result URLs are intentionally noindex. The approved non-demo catalogue is absent from the host, so public inventory SEO still needs measurement.

## Mobile comparison

Each cell lists **performance / FCP / LCP / TBT / CLS**. Metrics are median values, rounded for display.

| Route | Baseline | Round 1 public HTML | Round 2 resource changes | Round 3 home and support | Round 4 extended routes | Round 5 home retest |
| --- | --- | --- | --- | --- | --- | --- |
| home | 84 / 759 / 2409 / 500 / 0.023 | 98 / 801 / 2418 / 35.5 / 0.037 | 100 / 769 / 1809 / 57 / 0.035 | 100 / 777 / 1367 / 53 / 0.000 | 99 / 783 / 1367 / 134 / 0.000 | 100 / 817 / 1368 / 83 / 0.000 |
| listing-detail | 80 / 762 / 3175 / 524.1 / 0.000 | 100 / 760 / 1661 / 52 / 0.000 | 100 / 758 / 1656 / 27 / 0.000 | unchanged | unchanged | unchanged |
| public-search | 76 / 759 / 3262 / 641 / 0.000 | 99 / 759 / 1658 / 86.5 / 0.000 | 100 / 939 / 1380 / 60 / 0.000 | unchanged | 100 / 930 / 1373 / 3.5 / 0.000 | unchanged |
| populated-search | 82 / 759 / 2364 / 609.5 / 0.000 | 100 / 758 / 1431 / 34.5 / 0.000 | 100 / 932 / 1295 / 34 / 0.000 | unchanged | 100 / 938 / 1298 / 35.5 / 0.000 | unchanged |
| locality-indiranagar | 80 / 758 / 2444 / 578.7 / 0.000 | 100 / 757 / 1431 / 9 / 0.000 | 100 / 956 / 1307 / 19 / 0.000 | unchanged | 100 / 1094 / 1387 / 87.5 / 0.000 | unchanged |
| empty-search | 84 / 758 / 758 / 645 / 0.001 | 100 / 757 / 757 / 82.5 / 0.000 | 100 / 853 / 853 / 7.5 / 0.000 | unchanged | 100 / 916 / 916 / 6 / 0.000 | unchanged |
| support | 81 / 839 / 839 / 809.5 / 0.011 | 100 / 758 / 758 / 15.5 / 0.009 | 99 / 838 / 838 / 147 / 0.009 | 100 / 758 / 758 / 6 / 0.000 | 100 / 759 / 759 / 10 / 0.000 | unchanged |
| legal-terms | 100 / 757 / 757 / 11.5 / 0.000 | 100 / 778 / 778 / 47 / 0.000 | 100 / 840 / 840 / 10.5 / 0.000 | unchanged | unchanged | unchanged |
| legal-privacy | 100 / 757 / 757 / 26 / 0.000 | 100 / 795 / 795 / 22.5 / 0.000 | 100 / 809 / 809 / 35.5 / 0.000 | unchanged | unchanged | unchanged |
| account-deletion | 92 / 758 / 758 / 343.5 / 0.050 | 100 / 823 / 823 / 17.5 / 0.000 | 100 / 776 / 776 / 9.5 / 0.000 | unchanged | unchanged | unchanged |

## Evidence behind the changes


1. **Profile first.** The first archived mobile home, detail and search traces contained 15,356, 13,886 and 13,848 events respectively. The raw RunTask counts above 50 ms were 5, 4 and 5. Entry and common script coverage left 177,120, 195,318 and 177,669 bytes unused. Follow the entry through Expo Router, the RN Web layout, providers, shared validation, search state and route components. The app boot replaced meaningful HTML even on anonymous reads. Native code, user state and consent-sensitive features remain in the full application.
2. **Render the public decision path first.** The Worker reuses the API and shared form, policy and escape helpers. Results and room facts arrive with the document. City, area, budget and room type work with HTML GET. Session-bound access, location, nearby search, richer filters, saving, visit requests, messages and deletion enter the existing app. The first search response is reused on handoff. Maps, geolocation, permissions and third-party runtime initialization are absent from ordinary anonymous navigation. Guest history uses tab storage. Featured results are bounded, cancellable, validated, retryable and distinct from empty inventory.
3. **Reduce the waterfall.** The first home median still had a 2,418 ms LCP and a heading font shift. Matching the phone preload and picture to a 640-pixel asset, removing application-only styles, using a smaller logo and loading licensed Inter subsets reduced the critical bytes. The font subsets retain the rupee glyph, selected punctuation and arrows. The original faces remain available for other text. Search no longer needs executable JavaScript to submit filters. No shared application runtime was removed from native builds.
4. **Address residual costs.** Round two home reached a 100 median but 1,809 ms LCP missed the time limit. Its 51,218-byte phone WebP now has a 25,769-byte 640-pixel AVIF preferred source, with a WebP fallback and wider variants preserved. Moving the library link ahead of dynamic results eliminated its mobile shift. Support had a 99 median, 147 ms TBT and a 268 ms unattributed browser task in one sample during concurrent work. Its full font requests transferred 134,421 bytes. The final change removes app-only CSS and uses the smaller faces on that guest page. Timing improvements cannot all be attributed to fonts.
5. **Preserve cache boundaries.** Hashed app scripts retain negotiated compression and immutable caching. Account-aware and public catalogue documents use no-store across the session boundary. Static paths without content hashes can revalidate. No prewarmed cache or external redirect was used. A single responsive listing cover is requested per first card. The full application budget remains 365,220 Brotli script bytes and 88,124 preloaded font bytes.

### One cold mobile sample per route, before and after

These are network transfer bytes including headers, from sample 1. The time column uses Lighthouse bootup-time in milliseconds. Browser task attribution differs from the raw RunTask count above.

| Route | Requests | Script bytes | Font bytes | Image bytes | Bootup time |
| --- | --- | --- | --- | --- | --- |
| Home | 25 → 15 | 378,335 → 5,186 | 179,424 → 58,261 | 228,270 → 129,712 | 2,616.8 → 35.1 |
| Search | 20 → 10 | 374,641 → 0 | 179,424 → 38,702 | 99,539 → 97,116 | 2,009.5 → 22.7 |
| Detail | 18 → 9 | 395,383 → 5,186 | 179,424 → 134,421 | 55,434 → 47,045 | 1,667.2 → 18.5 |

## Reproduction and records

Use Node 24, the README's disposable browser DB, separate uploads and a fresh production build. Run the API on loopback port 4312 and `node scripts/serve-release-qa.mjs apps/mobile/dist 3318 http://127.0.0.1:4312`. Set CHROME_PATH to the installed Chrome executable. Run `node scripts/lighthouse-audit.mjs scripts/release-lighthouse.json <fresh-directory> 5`, then the report and release checks. Never reset a shared database. Do not copy demo inventory to a host.

[Previous samples](../var/qa/mission-20261216/lighthouse-release/summary.json) · [Round 1](../var/qa/acceptance-20261217/cold/summary.json) · [Round 2](../var/qa/acceptance-20261217/second/summary.json) · [Round 3](../var/qa/acceptance-20261217/third/summary.json) · [Round 4](../var/qa/acceptance-20261217/fourth/summary.json) · [Round 5](../var/qa/acceptance-20261217/fifth/summary.json) · [Latest groups](../var/qa/acceptance-20261217/latest.json) · [Strict comparison](../var/qa/acceptance-20261217/measured-final.json)

Each round directory preserves the sample HTML, JSON, compressed traces, device indexes and SHA-256 records. These are private QA artifacts. Keep these separate from approved release evidence. For origin timings and hosted limitations see [the performance report](FINAL_PERFORMANCE_REPORT.md).
