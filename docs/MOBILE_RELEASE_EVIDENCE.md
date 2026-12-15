# Mobile release evidence

## Phase 5 distribution intake · 12 December 2026

**F-06 blocked · F-18 final artifact evidence missing.** Static inspection of the retained `6f10a8e24b32` source found Android and iOS identifiers `in.findnearpg.app` in `apps/mobile/app.json` and internal preview distribution in `eas.json`. All 14 mobile worksheet fields are empty. No EAS, Apple, builder or device access was attempted.

| Platform | Required independent evidence from release engineering and QA | Result |
| --- | --- | --- |
| Android | Approved EAS project, staging origin and protected signer profile. Signed preview artifact digest, signature and expected certificate fingerprint, final manifest and permission review, physical installation and cold start without Metro. | No approval or signed candidate. Debug outputs excluded. |
| iOS | Authorized Apple team and macOS/Xcode or EAS builder, provisioning and signing references, final bundle ID, entitlements, privacy metadata, signed artifact digest, physical install and launch. | No approval or signed candidate. |

Obtain separate signing, build and physical test permissions linked to the exact source and authorized origin. [Device results](ACCESSIBILITY_TEST_RESULTS.md) remain open. No store submission is authorized.

## Phase 2 · 12 December 2026 · F-06 high and F-18 medium

**BLOCKED.** Mobile release engineering received no new project link, approved origin, signing or provisioning reference, builder authorization or signed artifact. The 14 mobile inputs in the supplemental worksheet remain blank. The app/EAS configuration still targets `in.findnearpg.app` for Android and iOS and the internal preview profile remains configured. Rehashing the local Android output matched the previously excluded debug APK below. No new package signer or signed manifest can be attested.

The new source candidate changes only API code, tests and migration 011. No mobile build, installation or submission was performed. The release owner must authorize the exact candidate and staging origin, provide protected signer references and device access, then verify the downloaded artifacts using the checks below. Windows device inventory and local configuration do not establish cloud or Apple authorization.

## Prior platform inspection

**12 December 2026 · F-06 high BLOCKED · F-18 medium locally verified on retained XML only**

Mobile release engineering owns signing. Platform QA and privacy review own device and disclosure acceptance. No EAS build, Apple archive, install or submission was authorized or performed.

## Reviewed inputs and artifacts

| Check | Evidence and remaining limitation |
| --- | --- |
| Identity | `apps/mobile/app.json` declares `in.findnearpg.app` on both platforms, version `1.0.0`, Android code 1, iOS build 1, orientation default and tablet support. `eas.json` uses remote versioning. Record actual build numbers from signed artifacts. |
| Profiles | Preview selects internal distribution, preview environment and Android APK. Production selects auto-increment, production environment and Android app bundle. Development uses a development client. No approved project link, profile reference or builder was supplied. |
| Endpoints | In-process tests of `app.config.js` for preview and production rejected missing endpoints, HTTP, an API path and local inbox mode. Both accepted a synthetic HTTPS origin. Syntax checks cannot bind a build to a real approved API. Check the embedded origin and live requests separately. |
| Android XML | Reparsed the retained release merged manifest, SHA-256 `5a23a8212630596ea4187270efe8f2b1f7bac39ef56d85eb7116fd80390d4572`. Package and local version matched. Permissions were INTERNET, ACCESS_NETWORK_STATE and the app-specific DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION. No storage, media, notification, overlay, biometric, camera or microphone permission was present. |
| Links and backups | The retained VIEW scheme is `findnearpg`. No verified HTTPS intent filter was found. Backup is enabled with SecureStore data extraction and backup XML references. Review actual packaged exclusions and verify no reusable session survives a device restore. Confirm whether verified links are required before claiming support. |
| Local APK | Android build tools 36.0.0 `apksigner verify --print-certs` returned success and identified **Android Debug**. SHA-256 `fd04d6070f8bef0629e5d767bade933ce2b6f7a52a543ed38c26b9062e25eff3`. Generated Gradle release configuration also points at debug signing. **Excluded**. No AAB or IPA found under the mobile project. The APK and retained XML are separate artifacts. |
| Apple configuration | Photo library purpose text is present. Camera, microphone and Face ID plugin prompts are disabled. The app declares a custom scheme. No explicit associated domains, signed entitlements, provisioning evidence or app privacy manifest were available for archive review. Inspect generated app and dependency manifests on the authorized builder. |
| Devices | ADB returned zero entries. Windows device inventory returned zero iPhone/iPad entries. The temporary ADB daemon was stopped. No authorized device lab, macOS/Xcode builder or signing session was available. |

## Authorized internal builds only

1. Release engineering supplies the EAS project reference and account authorization, builder identity, approved staging API origin without `/api`, profile/environment attestations, Android signing profile and expected certificate SHA-256, Apple team/profile references and registered test devices. Keep signing material in the approved system. Compare source and lock to [delivery](DELIVERY.md). Stop before any build if the project, environment, signer or version is ambiguous.
2. In a clean approved mobile build workspace use `eas build --platform android --profile preview` only after cloud-build authorization. Capture build ID, source, UTC, toolchain and artifact digest. Use `apksigner verify --verbose --print-certs` on the downloaded APK and compare the certificate fingerprint with the independently approved signer. Reject debug, unknown or mismatched signers. Use `apkanalyzer manifest print` on the **same APK** and compare package, version, debuggability, transport, permissions, exported components, intent filters and backup rules. Verify any later AAB separately.
3. For iOS use an authorized macOS/Xcode archive or `eas build --platform ios --profile preview` with Apple signing approval. Validate the extracted app signature with `codesign`, compare its team, application identifier, profile validity, permitted devices, entitlements, keychain groups and distribution flags locally. Review Info.plist, transport exceptions, URL handlers, associated domains, usage strings and all PrivacyInfo.xcprivacy declarations. Record redacted results only.
4. Install each verified internal artifact on an enrolled physical device. Launch after force-stop and device restart with Metro and development tooling absent. Exercise deep links on cold and warm launch, reject malformed routes, verify the approved staging API, session persistence, expiry, revocation, offline recovery and denied photo access. Run [physical accessibility](ACCESSIBILITY_TEST_RESULTS.md). A successful web build supplies no native result.
5. Privacy owner reconciles `apps/mobile/app/legal/privacy.tsx` with the actual data inventory, SDK behavior, contact and authentication data, photos and verification documents, booking and review visibility, support, deletion, backup retention, Google Data Safety and Apple privacy disclosures. Record approval and any link-association requirements. No store submission.

**Acceptance evidence pending for each platform** — build reference, artifact SHA-256, signer comparison, platform metadata, endpoint evidence, privacy approval, device install/launch, accessibility results and independent review. No distribution authorization was granted.
