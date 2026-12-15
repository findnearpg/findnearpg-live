# FindNearPG on Android and iOS

The renter and owner apps use the same source in `apps/mobile`, the same Fastify API and the same PostgreSQL database as the [three websites](WEB_PORTALS.md). Admins use the admin website. A change to shared typography, colours, components or contracts reaches both apps.

| | FindNearPG | FindNearPG Owner |
|---|---|---|
| Audience | Renters | Property owners |
| Main tasks | Discover rooms, filter, save, request visits, review | Manage listings, rooms, photos, visits, reviews and verification |
| Android package and iOS bundle ID | `in.findnearpg.app` | `in.findnearpg.owner` |
| Link scheme | `findnearpg` | `findnearpg-owner` |
| EXPO_PUBLIC_APP_VARIANT | `renter` (default) | `owner` |
| Internal build profile | `preview` | `preview-owner` |
| Store build profile | `production` | `production-owner` |
| Direct Android APK profile | `production-apk` | `production-apk-owner` |

The app determines the audience at build time. Separate app IDs allow both to be installed on one phone. A formerly combined installation requires a new sign-in. Login, recovery, signup and navigation stay within the selected audience. Native API calls use `X-FindNearPG-Client: app-tenant` or `app-owner`. The API checks account roles and scopes the session digest. Each app keeps its own bearer credential in platform secure storage. Web cookies remain independent.

## Android and iOS links on the websites

On the renter homepage, **Mobile apps** jumps to the FindNearPG and FindNearPG Owner cards. Both show Google Play and App Store links. The renter and owner sign-in pages and the owner dashboard menu show only the relevant app. The administrator portal and installed applications omit these promotions.

[store-apps.json](../apps/mobile/store-apps.json) contains both names and package identifiers, also used by the Expo configuration. Each store can launch independently. Until a verified listing is configured, its branded badge is visible but non-clickable and says “Coming soon.” The site does not send visitors to broad store searches that could show unrelated apps. The website never serves the local test APK.

Each card has a separate Android APK option. Leave `androidDirectDownloadUrl` blank until the corresponding release is signed and checked. Use the App Store for public iOS downloads and TestFlight for approved beta testing.

For same-site Android distribution, stage the verified APK at `apps/mobile/public/downloads/<versioned-file>.apk` and set the matching `/downloads/<versioned-file>.apk` path. Start the filename with a letter or digit and use only letters, digits, dots, underscores and dashes. Run `npm run web:build`. A missing, empty or unlisted file, a nested directory or a duplicate download URL stops the build. The build writes the local paths to `dist/app-downloads.json`. Rebuild and restart the web server when changing downloads. The renter homepage offers both apps. The owner host serves only Owner. The admin host serves neither. Remove a withdrawn APK from the build input as well as clearing its URL.

For external hosting, use a distinct public HTTPS URL for each APK. Serve it as an attachment with the Android APK media type. Check the downloaded SHA-256, package ID, version and signing certificate against the approved release. The web build checks paths and file presence. It cannot establish mobile signing identity or verify an external host. Never stage the local QA APKs, which use the Android Debug key and a development API.

| Store | Before launch | When the public listing is verified |
|---|---|---|
| Google Play | `googlePlayPublished` is false | Set it to true for the corresponding package to enable the direct listing |
| App Store | `appStoreId` is an empty string | Set it to the numeric Apple ID as a string, excluding the `id` prefix. The direct link uses `https://apps.apple.com/app/id<Apple ID>` |
| Direct Android APK | `androidDirectDownloadUrl` is empty | After signing and independently checking the candidate, stage the versioned APK in the web build input and set the exact same-site path or reviewed HTTPS URL. Keep an installable production build separate from the Play Store AAB. |

Verify the app name, developer and store listing in the target region before enabling each link. Keep the bundle identifiers unchanged. Run `npm run web:build` and verify the buttons on both sites before releasing the rebuilt website. Restore the pre-launch settings and rebuild to roll back a link. Publishing an app in the store does not change the website automatically.

### Website and direct-download checks on 15 December 2026

An earlier lookup on 15 December found no matching store listings for the two package IDs. Treat that as dated research and verify the actual publisher and listing again before enabling store links. The current `store-apps.json` keeps both Play flags false and both App Store IDs blank, so all store badges show “Coming soon” without navigation. No store submission or download took place.

All 19 Edge cases passed using an isolated seeded database and upload directory. The download case checked both cards, store icons, unpublished links, portal visibility, the 320 px layout and desktop alignment. Separate HTTP tests used temporary bytes to check the attachment name, media type, length, content, HEAD requests and portal restrictions. A signed release download remains unverified. [Desktop section](../var/qa/apps/apps-store-section-production-desktop.png) · [Mobile section](../var/qa/apps/apps-store-section-production-mobile.png)

Store icon artwork is bundled locally at `apps/mobile/public/assets/stores`. The Google Play 2022 icon is credited to Google on Wikimedia Commons under its public-domain text-logo designation. The App Store icon is attributed to Apple on Wikimedia Commons. Both marks remain subject to their respective trademarks. See [Google Play icon source](https://commons.wikimedia.org/wiki/File:Google_Play_2022_icon.svg) and [App Store icon source](https://commons.wikimedia.org/wiki/File:App_Store_(iOS).svg).

The website components are in `apps/mobile/src/StoreLinks.tsx` and `apps/mobile/src/store-links.css`. [Expo's Android package guide](https://docs.expo.dev/build-reference/apk/) describes why direct installation and Google Play use different outputs. The [build profiles](../apps/mobile/eas.json) inherit the production environment for both outputs.

## Local Android test

Run `npm run dev` as described in the [README](../README.md) using a private local database and demo accounts. Use the mobile API on port 4000. Port 3000 serves browsers. The local QA APKs contain JavaScript and use a development signing key. They run without Metro or Expo Go. They need the computer for API access.

From the repository root with one authorized test phone or emulator connected, run

```powershell
adb devices -l
adb reverse tcp:4000 tcp:4000
adb install -r .\var\qa\apps\FindNearPG-renter-local.apk
adb install -r .\var\qa\apps\FindNearPG-owner-local.apk
```

Use `adb -s SERIAL` before each command if multiple devices appear. Restore reverse forwarding after reconnecting. If an existing installation has a different signer, use a separate test device. Uninstalling would erase its local data.

### Rebuild the local APKs on Windows

Use a fresh, short, space-free checkout per variant, with the Android SDK, JDK, NDK and CMake installed. Do not reuse a generated native directory from the other app. From the root, run the following for each variant. Set the variant to `owner` on the second run.

```powershell
npm.cmd ci
$env:EXPO_PUBLIC_APP_VARIANT="renter"
$env:EXPO_PUBLIC_API_URL="http://127.0.0.1:4000"
$env:NODE_ENV="production"
$env:CMAKE_BUILD_PARALLEL_LEVEL="2"
Set-Location apps/mobile
& ..\..\node_modules\.bin\expo.cmd prebuild --platform android --no-install
Set-Location android
.\gradlew.bat -I ..\..\..\scripts\windows-ndk.gradle --max-workers=2 --no-parallel '-Pkotlin.compiler.execution.strategy=in-process' '-PreactNativeArchitectures=arm64-v8a,x86_64' :app:assembleRelease
```

Copy `app/build/outputs/apk/release/app-release.apk` to the appropriate filename above. The local-only plugin allows HTTP to 127.0.0.1 for this exact URL when no EAS profile is set. A release Gradle task alone does not establish store signing.

## Internal distribution

1. Register the two identifiers with the intended Apple and Google accounts. Check ownership of the existing renter ID and its signing key. Set up the corresponding EAS project IDs via `RENTER_EAS_PROJECT_ID` and `OWNER_EAS_PROJECT_ID`. Check the resolved name, scheme and identifier with `expo config --type public` for each variant in `apps/mobile`. See [Expo app variants](https://docs.expo.dev/build-reference/variants/).
2. Set `EXPO_PUBLIC_API_URL` to the approved HTTPS API origin without `/api` and keep the local inbox disabled. Keep signing keys, database logins, provider credentials and service accounts outside the repository and app bundle. Configure the API to receive the native client headers. Check [release prerequisites](RELEASE.md).
3. From `apps/mobile`, use `eas build --platform android --profile preview` or `preview-owner` for internal APKs. For iOS internal distribution, use `--platform ios` and the corresponding preview profile with authorized devices and provisioning. Run the tests below.
4. Use `production` and `production-owner` with `--platform android` for signed AABs and `--platform ios` for App Store builds. Verify the package, signing identity, version, endpoint, entitlements, installed permissions and artifact hash for each build. Obtain approval before uploading to Play internal testing or TestFlight. Track the two apps separately.

## Optional device notifications

The inbox works independently of push. Leave push disabled until credentials and private storage are provisioned. For enabled builds follow [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/). Configure each project’s Android Firebase file using `RENTER_GOOGLE_SERVICES_FILE` or `OWNER_GOOGLE_SERVICES_FILE`, its FCM credentials, and its iOS APNs signing credentials. Set `EXPO_PUBLIC_ENABLE_PUSH=1` at build time. Rebuild after changing native configuration.

The API checks for new unread inbox items every 30 seconds when `PUSH_DEVICE_DIR` points to a private absolute directory outside the web root and photo storage. Restrict access to the API account. It stores the push address, session digest and last update time. Set server-only `EXPO_ACCESS_TOKEN` if push security is enabled. The initial implementation is for one API process. It sends a generic reminder that opens the authenticated inbox. It removes registrations on opt-out, invalid sessions and direct unregistered-device errors. Delivery receipts and multi-instance coordination remain future work. Verify delivery on actual devices before enabling push for customers.

## Device acceptance checklist

- Install both apps together. Sign in to each with a different local test account. Check cold starts, wrong-role rejection, direct links, recovery, sign-out and that signing out of one leaves the other signed in.
- In FindNearPG, search by area, inspect room pricing, save, request a visit and check booking status. In Owner, check dashboard, edit a draft, pick a photo, change availability, respond to the visit and check reviews. Keep all test activity on disposable data.
- Test offline retry and denied permissions. Check real device notifications with opt-in, refusal, app backgrounded, cold launch, opt-out and session expiry. Check account deletion on disposable accounts only.
- Test Android TalkBack and iOS VoiceOver, large text, keyboard overlap, safe areas, focus order, reduced motion and rotation. Record OS, model, version, signer, result and evidence for each app.
- Capture release screenshots using synthetic listings and no real contact details. Review privacy and support URLs, account deletion instructions, store disclosures and reviewer access. Keep developer test artifacts separate from [release evidence](MOBILE_RELEASE_EVIDENCE.md).

## Store copy drafts

| App | Short description | Screenshot sequence |
|---|---|---|
| FindNearPG | Find PG rooms in Bengaluru, compare rent and request a visit. | Search, room details, saved rooms, visit status |
| FindNearPG Owner | Manage PG listings, update beds and respond to visit requests. | Dashboard, listings, room availability, visit requests |

Use the supplied brand assets in `apps/mobile/assets`. Include the full Owner name in its store listing. Review actual signed builds and device screenshots before publishing.

## Location selection in the renter app

Tap the location above the search field on Home or Search. Select a city, search the locality list, or choose **Use current location** and confirm a suggestion. Home, room shortcuts, budgets and Search share the current location filters. Recent selections are held in memory for the current account or guest. Choose **All cities** to remove both location filters.

The optional foreground lookup uses the phone’s location service and stops listening after a fix, cancellation or timeout. The API receives place names. Property coordinates are unavailable, so results use city and locality text matching. No radius or distance ranking is implied. Locality counts cover approved, unarchived PGs with rooms before other search filters.

### Build and QA

- Release the API with GET /api/locations before distributing the new renter build. The endpoint takes q (up to 80 characters) and page (1–100) and returns up to 20 localities per page.
- Regenerate native projects from app.config.js in a clean build workspace and rebuild with expo-location. An existing binary cannot acquire the native module through a JavaScript update. Keep existing native edits and signing configuration intact.
- On Android and iOS, verify denied access, approximate access, location services off, cancellation, slow fixes, unsupported cities and manual search. Confirm the owner build does not prompt. Check narrow screens, large text and screen reader navigation.
- The local API suite passed 119 tests on disposable PostgreSQL. The isolated picker harness in var/qa/location-picker-test.cjs used simulated location responses and UI controls. Physical GPS and native layouts remain unverified.

Implementation spans apps/api/src/routes/listings.ts, apps/api/test/api.test.ts, apps/mobile/app.config.js, apps/mobile/package.json, package-lock.json, the renter Home and Search tabs, app/legal/privacy.tsx, src/api.ts and src/renter/{Discovery.tsx,LocationPicker.tsx,library.ts}.
