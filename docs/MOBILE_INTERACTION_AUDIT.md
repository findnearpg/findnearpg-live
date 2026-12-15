# Mobile interaction audit · 15 December 2026

Local QA only. The checkout contained earlier work. This record covers the following edits under apps/mobile.

| File | Finding and change |
| --- | --- |
| src/search-state.tsx | Cancel pagination when leaving or changing filters, prevent duplicate taps, retain prior results on same-filter failure and distinguish page errors. |
| app/(tabs)/search.tsx | Keep native results visible during refresh and retry the failed page in place. The shared error handling also affects web search. |
| src/renter/PhotoPager.tsx | Add previous-photo and failed-image retry actions with named touch targets. |
| src/owner/OwnerNavigation.tsx | Shorten Dashboard to Home and match the renter selected-tab indicator. |
| app/owner/index.tsx | Enable pull-to-refresh and check account and section before reusing results. |
| src/ui.tsx | Enable owner refresh controls and keyboard dismissal on drag. |
| src/hooks.ts | Calculate remaining resend time from a deadline after backgrounding. |

Mobile TypeScript, lint and four portal/download tests passed. The isolated Chrome harness in var/qa/mobile-audit-search.cjs passed 11 checks with simulated responses. Both variants exported Android and iOS Hermes bundles with a loopback API setting. Metro warned about NO_COLOR and FORCE_COLOR. These exports are for local QA only.

## Remaining checks

1. On Android and iOS, exercise narrow and large layouts, larger fonts, screen readers, image retry and both gallery directions.
2. Against a disposable seeded API, verify owner account changes, visit actions, refresh during slow connections, saved listings, authentication and resend after backgrounding.
3. Check shared web search and owner dashboard against the same disposable environment. Verify signed builds and distribution settings separately.
