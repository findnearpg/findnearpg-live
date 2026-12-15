# FindNearPG renter app

15 December 2026 · Local QA

[Compare the Android screens](../var/qa/FindNearPG-renter-preview.html) or [open the local APK](../var/qa/apps/FindNearPG-renter-local.apk). These files live in the ignored QA directory on the development computer. The comparison uses seeded demo listings and accounts.

## What changed

The installed renter app keeps the FindNearPG mark, type and warm orange accent. On the same 720 × 1560 Android screen, the first room photo starts around pixel 532 instead of 1,302. Home shows the full first listing and two budget shortcuts. Search fits three full results where one previously fit. Measurements are specific to the emulator, font size and demo listings.

| Files under `apps/mobile` | Renter experience |
|---|---|
| `app/(tabs)/_layout.tsx`, `src/ui.tsx` | One header per tab, notifications, selected-tab highlight, smaller insets and pull-to-refresh on data screens |
| `app/(tabs)/index.tsx`, `app/(tabs)/search.tsx`, `src/renter/Discovery.tsx`, `src/search-state.tsx` | Locality shortcuts, budget tiles, a filter sheet with draft changes and compact results |
| `src/ListingCard.tsx`, `app/listing/[id].tsx`, `src/renter/PhotoPager.tsx` | Swipeable featured listings, responsive results, a larger single result, room photos with a tappable counter |
| `app/(tabs)/saved.tsx`, `app/(tabs)/bookings.tsx`, `src/renter/GuestPrompt.tsx` | Shortlist actions, booking status and date, All, Active and History filters, guest sign-in and browsing options |
| `app/(tabs)/account.tsx`, `app/auth/sign-in.tsx`, `app/auth/sign-up.tsx`, `app/auth/verify.tsx`, `app/auth/recover.tsx` | Compact account menu and one brand mark during authentication |

These changes use the native renter variant. Web discovery keeps its banner and search form. The app still uses the existing API, role checks, authentication and storage. No new dependencies or schema changes are required.

## Local installation

Use the [Android testing instructions](MOBILE_APPS.md) with a development device. The installed app includes its own JavaScript and uses the local API. The API must be running on port 4000 with `adb reverse tcp:4000 tcp:4000` active. The build uses the Android development signing certificate. Keep it out of the stores. A checksum-matched copy of the preceding APK was retained in the local build directory before replacement.

## Checks

- TypeScript, lint, the web export, two portal metadata tests and 115 API tests passed. The API tests used a loopback test database. The final local renter, owner and admin entry pages opened in Edge at 390 pixels with no console errors or failed requests.
- The Edge suite ran against a separate seeded database and uploads directory. The first 17 tests passed before the run was interrupted. The final responsive test passed separately at 320, 390, 768, 932 and 1,440 pixels.
- Android 14 emulator checks included swiping the featured cards, opening PG details, swiping to photo two, filtering to a monthly maximum of ₹10,000 and resetting the results. Guest sign-in returned to Saved. The standard layout and the narrow 320 dp layout were inspected.
- The final APK installed over the previous test build and restored the session. Both Saved links opened the intended screens. Active and History separated the confirmed and completed visits. Sign-out restored guest access. The ₹5,000 guest shortcut showed the empty result and Clear filters action. No app crash or FindNearPG ANR appeared in the final emulator logs.
- The Android package, scheme, development signature, local API address and installed APK digest were verified. All 17 changed source files matched the Android source map. The final APK SHA-256 was `01EC71E6F38BA0834BA306476898969F6B27406CE1CF3FBC174763019BE45FEA`. Gradle reported deprecated features that will need attention before upgrading to Gradle 10.
- The iOS Hermes export passed. The nine preview sections and image enlargement controls worked at 360 and 1,366 pixels in Edge.
- Physical phones, iPhone installation, screen readers and store distribution remain unverified. Local builds and screenshots are separate from release evidence.
