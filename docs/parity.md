# Web ↔ mobile parity

Source of truth: the web repo `smart-aqua-pro-v1`, branch `feat/device-pipeline`.
Mobile branch: `feat/mobile-parity` (built on Gian's `feat/device-claiming-calibrated-controls-2026-11-07`).

✅ = same feature on mobile · 🟡 = partial (see note) · 🌐 = web-only by design

| Area | Web feature | Mobile | Notes |
|---|---|---|---|
| **Shared logic** | `monitoringAssessmentCore.ts` (rule engine) | ✅ | Byte-identical copy. Checked by the web repo's parity tests |
| | Telemetry parser, freshness (60 s), validity | ✅ | `device-telemetry-parser.ts` and `device-telemetry.ts` mirror `normalizeTelemetry` and `types/device.ts` |
| | Schedule validation | ✅ | `schedule.ts` copied verbatim (30 min feeding gap, 1–24 h, HH:MM, light on ≠ off, Asia/Manila) |
| | Claim URI parser | ✅ | `claim-uri.ts` copied verbatim |
| | TOTP flows | ✅ | `mfa.ts` / `mfa-mock.ts` copied |
| **Auth** | Email/password sign-in and sign-up | ✅ | Gian's flow |
| | Email verification | ✅ | Gian's flow; also resumes a pending invite |
| | TOTP MFA challenge at sign-in | 🟡 | Code path built. The Auth emulator cannot run TOTP, so it needs a deployed project to verify |
| | Optional TOTP enrollment | ✅ | The emulator mock (code `123456`) can be clicked through |
| **Roles** | Org switcher, Owner/Caretaker badge | ✅ | |
| | Caretaker limits (no profile, threshold or schedule edits) | ✅ | The UI hides these; the Firestore/RTDB rules enforce them |
| | Empty states ("Add your first device" / "Waiting for an invite") | ✅ | |
| **Monitoring** | Tank list with the server `condition` badge | ✅ | Client engine only as fallback |
| | Live RTDB readings | ✅ | |
| | Per-parameter status, Sensor error / Not monitored / Draft thresholds / Custom | ✅ | |
| | Clear/Cloudy turbidity category | ✅ | Shown only when the device sends it; no NTU is invented |
| | Next-cleaning card | ✅ | |
| | History charts (`sensor_readings`) | 🟡 | 24 h / 7 d / 30 d line charts. No CSV export of raw rows (the web's data-logs table); reports cover CSV |
| **Prescriptive** | Recommendations: action, basis, preCheck | ✅ | |
| | Applied → pre-filled `logMaintenance` form | ✅ | |
| | Dismiss | ✅ | |
| | Standalone "Log maintenance" and history | ✅ | |
| | Alerts: severity, occurrences, last seen, linked recommendation | ✅ | Opening one marks it read |
| **Device controls** | Feed / filter / light, manual in automation mode | ✅ | Gian's panel |
| | Command status pending → done / failed / no response | ✅ | "No response" is neutral grey, with the web's explanation |
| | Command history (`command_logs`) | ✅ | |
| | Schedules: owners edit, caretakers view | ✅ | Also "No schedule set" (web `61cf434`) |
| **Claiming** | QR scan (`expo-camera`) and manual ID + code | ✅ | Calls `claimDevice`. Gian's `/api/devices/claim` route is not used |
| | Wi-Fi hotspot help step | ✅ | Text only; the app does not join the hotspot itself |
| | Org name on the first claim | ✅ | Optional, as on the web |
| | Setup wizard (dimensions → volume, filter, fish and weights with bioload preview, thresholds review) | ✅ | |
| **Team** | Invite with copy and native share | ✅ | |
| | Invite deep link `smartaqua://invite/<token>` | ✅ | The https link opens the web invite page. App Links come after the Vercel deploy and `assetlinks.json` |
| | Members, tank assignments, remove, promote/demote, last-owner guard | ✅ | |
| | Revoke a pending invite | ✅ | |
| **Push** | Native FCM token in `users/{uid}/fcmTokens` | ✅ | Real Android registration and a neutral notification receipt were confirmed by the owner on 2026-11-09 in the configured native development APK. Expo Go is unsupported; emulator builds still use the outbox |
| | Permission only after "Turn on alerts" | ✅ | |
| | Notification tap → tank | ✅ | Reads `data.aquariumId` from the functions' payload |
| | Notification preferences | ✅ | Same document as the web |
| | iOS push | 🟡 | Needs an Apple Developer account and an APNs key. The Firestore rule also only allows `web`, `ios-pwa` and `android` today, so an iOS token write is denied until the rule allows `ios` |
| **Reports** | List, in-app summary, generate | ✅ | |
| | PDF/CSV download | ✅ | Downloaded, then opened through the system share sheet |
| **Admin** | Platform-admin rules editor, org admin, audit log | 🌐 | Web only. Mobile admins see Gian's read-only directory |
| | Owner audit log | 🌐 | Not ported |
| | Support threads | 🌐 | Not ported |

## Mobile presentation refresh (2026-11-09)

The mobile UI now uses a consistent dark teal surface, compact safe-area headers,
distinct native tab icons, readable sensor cards and 44–50 dp primary touch targets.
The shared components also update claim/invite/setup, account and secondary pages;
sign-in, Team, schedules, profile forms, History and Reports received layout cleanup.
No backend, rules, calibration, authorization or equipment-command logic was changed
for this refresh. Opening a disclosure is presentation state only.

Web presentation behavior carried over:

- Command history and recommendations start collapsed; all currently loaded entries
  remain available in bounded, scrollable disclosures.
- Monitoring links to an aquarium-scoped Assessment page instead of embedding the
  full assessment. Calibration/limitation notes are collapsed there.
- My Alerts shows five entries first and expands the rest. The date picker filters
  the last-seen date in UTC+8, over the existing loaded history (up to 50 per tank),
  without adding historical queries. Opening an alert still only marks it read;
  it does not acknowledge, resolve or delete it.
- Monitoring shows plain `314 ppm`-style values and Clear/Cloudy turbidity labels,
  respecting existing telemetry validity and freshness flags. No NTU is inferred.
- Push registration and phone-permission recovery remain visible in Settings;
  severity, reminder and tank-mute preferences are in an expandable section.

Checks: TypeScript, component interactions and formatting tests, the existing mobile
unit suite (including push registration), and an Android production JS/Hermes bundle
export. These do not establish physical screen quality or hardware operation.
The current session had no connected UI preview surface; on-phone visual review,
large-font/landscape review and VoiceOver/TalkBack review remain manual checks.
Existing screenshots below describe the older November 7 emulator verification,
not screenshots of this refresh.

This is JS-only: reload the installed development app with Metro running; no native
reinstall is needed. A previously built standalone release APK will not receive the
new UI without a rebuild/distribution step.

## What to demo where
- **Mobile:** QR claim → wizard, live tank, Applied → log maintenance, commands with status, the invite link opened on the phone, push (or the outbox), report PDF.
- **Web:** rules editor, org admin, audit log, data-log export, and anything platform-admin.

## Verified on the Android emulator (2026-11-07)

Setup: `npm run demo -- --mfa-mock` in the web repo, `dist/smartaqua-pro-emulator.apk` on an API 36 emulator. Screens are in `docs/screens/`.

| # | Check | Result | Screens |
|---|---|---|---|
| 1 | The owner signs in and sees "Davao Pet Shop", 2 tanks, live readings and recommendations | ✅ Server condition: Tank B CRITICAL, Front Counter NORMAL | `01-tanks`, `03-condition`, `05-recommendations-more` |
| 2 | Freshly provisioned device → claim → wizard → tank appears | ✅ Through the label's `smartaqua://claim?…` URI. The in-app camera scan needs a physical label and phone | `25-add-device-wifi`, `28-wizard-bioload`, `29-wizard-thresholds`, `30-tanks-after-claim` |
| 3 | Invite link on mobile → accept → caretaker sees only tank 1 | ✅ Tested with an existing account (sign-in path). The keep-token-through-sign-up path is unit tested, not clicked through | `20`–`24` |
| 4 | Abnormal reading → push → deep link to the tank | 🟡 The functions emulator handed a CRITICAL alert to this phone's token in `dev_notification_outbox` (97 ms) with `data.aquariumId`, and `smartaqua://tank/<id>` opens the tank. Real FCM delivery and a real notification tap need `google-services.json` | `17-settings-alerts-on` |
| 5 | Applied → log maintenance → recommendation applied | ✅ `maintenance_actions` row linked to the recommendation, which moved to `applied` | `06`, `08` |
| 6 | Command pending → done with a simulated ack | ✅ Also checked: "No response" after 30 s with the neutral explanation | `09`, `10`, `11` |
| 7 | A report PDF opens | ✅ Generated, downloaded from Storage, rendered (4 pages) | `13`, `15` |
| 8 | Web `test:mobile-parity` passes against this branch | ✅ 9/9; `monitoring-assessment-parity` 11/11 | — |
