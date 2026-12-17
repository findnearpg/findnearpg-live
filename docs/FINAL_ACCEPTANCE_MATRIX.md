# FindNearPG acceptance matrix

The baseline is `2037604` (108 paths). Local evidence for this pass lives in
`var/qa/acceptance-20261217/`. Keep it separate from signed releases.

- [x] Review the eight reports, the 108-path inventory and the remote job.
- [x] Inspect trace events, script coverage, dependency loading and public rendering.
- [x] First five-run medians for discovery. Mobile home 98, search 99, detail 100.
- [x] Second discovery medians reached 100 across the three main pages. Home LCP 1,809 ms still misses. First guest tests passed all three engines.
- [x] Validate the smaller phone image, support fonts, delayed-font rendering and extended guest controls.
- [x] Inspect the deployed version, bindings, provider events and five current API reads.
- [ ] Establish the hosted cause and validate a replacement in an isolated environment.
- [x] Exercise migration 013, restricted access, paired recovery and rollback locally.
- [x] Verify three empty public searches and prepare the [intake worksheet](OWNER_PROPERTY_ONBOARDING.md).
- [ ] Witness consented hosted publication, recovery, visits, paging and recovery.
- [x] Both mobile configurations and four production-mode Hermes exports inspected.
- [x] Android Windows native build compatibility fix added and covered by regression tests; clean isolated Expo prebuilds and renter/owner unsigned arm64 QA AAB builds passed, with SHA-256 recorded. Signing and device acceptance remain open.
- [ ] Obtain platform-specific signing and physical-device evidence.
- [x] 176 automated tests, 55 PostGIS integration checks, static checks and dependency audit.
- [x] Finish full browser flows and inspect all final build outputs, including both unsigned Android QA AABs. Signing, device validation and store acceptance remain separate gates.
- [x] Reconcile the current reports, changed-file record and external decisions. The remaining hosted and device gates are explicit hold items.
