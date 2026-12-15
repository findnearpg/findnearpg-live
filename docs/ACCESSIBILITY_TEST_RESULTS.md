# Physical accessibility results · F-10

## Phase 5 physical QA intake · 12 December 2026

**F-10 · BLOCKED.** The Phase 4 ZIP's `operations/device-runs.csv` was parsed and checked for unique platform, case, mode and orientation combinations. The [handoff](PHASE5_OWNER_HANDOFF.md) preserves that worksheet. No device, signed artifact, authorized QA operator or lab approval was provided. The intake date is separate from device execution dates.

| Physical reader | Unique cases | Executed | Passed | NOT RUN |
| --- | ---: | ---: | ---: | ---: |
| Android TalkBack | 160 | 0 | 0 | 160 |
| iOS VoiceOver | 160 | 0 | 0 | 160 |
| Total | 320 | 0 | 0 | 320 |

No tester, execution date or evidence reference was recorded. Accessibility QA must obtain device authorization and [signed builds](MOBILE_RELEASE_EVIDENCE.md), then record device model, OS, reader version, build, artifact hash, tester, date, outcome and evidence for each journey. Check keyboard navigation, focus order, reader labels, touch targets, large text and magnification across tenant, owner and administrator workflows. Browser automation supplies no physical result.

## Phase 2 · 12 December 2026 · F-10 medium

**Physical testing BLOCKED.** Accessibility QA checked the original 18 grouped rows and the expanded 320-row worksheet. Every entry still reads NOT RUN. The latter covers 20 journeys on each of two platforms in four modes and two orientations. No device evidence or signed build was supplied. The Windows device inventory listed no matching Android ADB, iPhone or iPad entry. No remote lab access was authorized.

No TalkBack or VoiceOver journey was executed. Device model, OS, build, execution date and evidence remain unavailable. QA must attach one redacted device record per applicable case and justify unsupported orientations. The signed build must be linked to the exact source digest. The previous browser results do not close this gate.

## Physical acceptance matrix

**Medium · BLOCKED for release · 12 December 2026**

Accessibility QA and mobile QA own execution. Independent accessibility review is required. Android TalkBack and iOS VoiceOver each have **0 of 20 journeys executed**. The review date is not a device test date.

| Platform | Device model | OS version | App build and digest | Test date | Result | Physical evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Android TalkBack | NOT PROVIDED | NOT PROVIDED | NOT PROVIDED | — | NOT RUN | None |
| iOS VoiceOver | NOT PROVIDED | NOT PROVIDED | NOT PROVIDED | — | NOT RUN | None |

No attached devices or verified signed candidates were available. The existing package has 18 grouped worksheet rows, all NOT RUN. The detailed matrix below separates sign-in and review actions. Local Edge checks passed for web keyboard selection, accessible names, enlarged text and responsive screens. Native gestures, focus, zoom and touch accuracy remain untested.

## Protocol for every journey

Use only approved signed internal builds on real devices and isolated staging identities. Reserve a disposable account for deletion. Record model, OS, app version/build, artifact SHA-256, reader version, input mode, orientation, tester, UTC date, result, evidence reference, issue and reviewer per execution.

1. Use TalkBack or VoiceOver with touch exploration, swipe navigation and activation. Check each visible label is part of the accessible name. Verify role, value, selected/disabled state, hints, heading order and announcements without exposing secrets. Check focus on screen changes, dialogs, validation and return.
2. Repeat with a physical keyboard. Test forward and reverse traversal, activation, dismissal, visible focus, no traps and a usable alternative to drag gestures.
3. Test maximum supported text and display scaling, then platform magnification. Inspect wrapping, clipped controls, scrolling, sticky actions, keyboard occlusion and reachability in portrait and landscape where supported. Record constraints and justify any unsupported orientation.
4. Measure actual interactive bounds and spacing using platform inspection tools. Record units, dimensions and the approved platform criterion. Confirm adjacent actions can be selected without accidental activation. Verify content and status do not depend on color alone.
5. Capture sanitized evidence without personal details, OTPs or credentials. Record PASS only after all applicable modes succeed. File failures with reproduction steps, severity and affected build, then repeat on the corrected signed build.

| Case | Role | Journey | Expected observable behavior | Android | iOS |
| --- | --- | --- | --- | --- | --- |
| T01 | Tenant | Register and verify email | Every field and OTP digit has a name. Verification, invalid code, resend and cooldown are announced. | NOT RUN | NOT RUN |
| T02 | Tenant | Sign in, recover and sign out | Credentials stay private. Errors receive focus. Expired sessions return to sign-in predictably. | NOT RUN | NOT RUN |
| T03 | Tenant | Search and filter | Navigate suggestions, apply and clear filters, hear selected state, result count and empty state. | NOT RUN | NOT RUN |
| T04 | Tenant | PG details | Read rent, room availability, amenities and gallery controls in order. Back restores focus. | NOT RUN | NOT RUN |
| T05 | Tenant | Saved listings | Toggle save and remove. Announce state and restore focus after row removal. | NOT RUN | NOT RUN |
| T06 | Tenant | Book a visit | Choose dates and room, accept terms, correct invalid fields and hear confirmation or conflict. | NOT RUN | NOT RUN |
| T07 | Tenant | Review completed visit | Rating exposes value and selection. Submit and duplicate prevention are announced. | NOT RUN | NOT RUN |
| T08 | Tenant | Delete a disposable account | Read consequences, cancel safely, confirm, distinguish pending cleanup from completion and verify revocation. | NOT RUN | NOT RUN |
| O01 | Owner | Owner verification | Document purpose, picker return, validation and review state are accessible. | NOT RUN | NOT RUN |
| O02 | Owner | Create listing | Read required labels, room capacity, rent, errors and moderation state. | NOT RUN | NOT RUN |
| O03 | Owner | Edit listing | Existing values, changed fields and resubmission status are announced. | NOT RUN | NOT RUN |
| O04 | Owner | Upload photos | Permission denial, retry, progress, completion and removal are reachable. | NOT RUN | NOT RUN |
| O05 | Owner | Reorder photos | Move a photo without dragging, hear its new position and verify saved order. | NOT RUN | NOT RUN |
| O06 | Owner | Accept booking | Identify the correct visit, hear status and bed availability after acceptance. | NOT RUN | NOT RUN |
| O07 | Owner | Complete booking | Confirm the selected visit, announce completion and prevent duplicate action. | NOT RUN | NOT RUN |
| A01 | Admin | Moderate submissions | Open details, enter a reason, approve or reject and restore focus to the appropriate row. | NOT RUN | NOT RUN |
| A02 | Admin | Paginate queues | Reach next and previous controls, hear page change, loading and end of results. | NOT RUN | NOT RUN |
| A03 | Admin | Review users | Read role and verification context with unambiguous row actions. | NOT RUN | NOT RUN |
| A04 | Admin | Review listings | Read property, owner, photos and moderation status without confusing adjacent records. | NOT RUN | NOT RUN |
| A05 | Admin | Handle support | Open a ticket, navigate text, resolve and confirm state and focus in the queue. | NOT RUN | NOT RUN |

Release requires both platform records, measured targets, accessible completion of every journey and independent disposition of defects. No exception or acceptance is recorded.
