# Review handoff — 2026-11-07

Branch: `feat/device-claiming-calibrated-controls-2026-11-07`.
Companion web/firmware branch uses the same name in
`gehleegian/smart-aqua-pro-v1`. The owner will review and merge manually.

Includes enclosure-ID claiming through the existing trusted web endpoint,
aquarium profile integration, manual controls while automation is enabled,
reported relay-state synchronization, simulator UI removal, receive-time freshness
and Clear/Cloudy telemetry parsing/display. Existing prior monitoring/profile/
security work on this feature lineage is also included for review.

Set EXPO_PUBLIC_SMARTAQUA_API_URL from `.env.example` to the web/API origin.
Never put Firebase Admin credentials or device passwords in public Expo settings.
Native LAN development and production HTTPS follow the endpoint's documented
origin policy; there is no wildcard browser CORS bypass.

TypeScript and changed-source ESLint passed. Shared claim/monitoring contracts
passed with the companion web repository, including its 127 unit/contract and
108 local Firebase emulator tests. Mobile runtime behavior on a physical phone
and public deployment have not been newly verified by this publication step.
No credentials/build artifacts are included and no merge/deployment is performed.
