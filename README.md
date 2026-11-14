# SmartAqua Pro Mobile

This is the mobile app for SmartAqua Pro, built with Expo SDK 57, React Native 0.86 and expo-router. It is the owner and caretaker companion to the web dashboard in [`smart-aqua-pro-v1`](https://github.com/gehleegian/smart-aqua-pro-v1). Both apps use the same Firebase Authentication, Cloud Firestore collections, Realtime Database paths, organization model, Cloud Functions and **the same rule engine**.

- `src/utils/monitoringAssessmentCore.ts` is a byte-identical copy of the web's core. Thresholds and IF-THEN rules are loaded from Firestore (`species`, `rules`), never bundled.
- Classification and recommendations come from the server (the ingest function's `condition` summary and `recommendations`). The phone runs the same engine only as a fallback.
- The app never generates or simulates sensor telemetry. Missing or invalid readings show as unavailable or "Sensor error".

What the app does, compared feature by feature with the web, is in [`docs/parity.md`](docs/parity.md).

## Setup

```bash
npm ci
cp .env.example .env     # only for builds against a real project; the emulator scripts don't need it
```

## Run with Expo Go

Keep the existing Firebase environment configuration. In PowerShell:

```powershell
cd C:\new\smart-aqua-mobile
npm start
```

`npm start` (or `npm run start:go`) explicitly targets Expo Go over LAN, even
though `expo-dev-client` remains installed. Stop the previous Metro server with
Ctrl+C first. Install an Expo Go version compatible with this project's SDK 57,
connect the phone and computer to the same Wi-Fi, and scan the terminal QR code
inside Expo Go. Sign in to Expo CLI (`npx expo login`) and Expo Go with the same
Expo account if prompted. The app's Firebase login is a separate account.

To reset Metro's cache, use `npm start -- --clear`. If LAN is blocked, try
`npx expo start --go --tunnel` (the CLI may ask to install its tunnel dependency).
Do not use `--dev-client` when opening with Expo Go.

Expo Go is for UI/development checks, not full production-device verification.
Remote FCM push is unavailable there; the app keeps native notification imports
guarded and explains this in alert settings. In-app alerts remain available.
Custom `smartaqua://` invite links target the installed app, not Expo Go; use the
web invitation flow when testing with Expo Go. Native build configuration and
custom native plugins require a development build or APK.

Use `npm run start:dev` to return to the development build for remote push and
native app-link testing. No SDK downgrade, Firebase changes or native dependency
removal is needed for switching launch modes. Actual Expo Go launch on the phone
still needs verification.

## Run against the web repo's emulators (recommended)

```bash
# 1. web repo: emulators + seeded demo org "Davao Pet Shop"
cd ../smart-aqua-pro-v1 && npm run demo -- --mfa-mock

# 2. this repo: build and install the dev client on the Android emulator or phone
npm run android:emulator
#    or a standalone APK with the bundle embedded (no Metro):
node scripts/build-apk.mjs emulator && adb install -r dist/smartaqua-pro-emulator.apk
```

- Android emulator → host is `10.0.2.2` (the default). On a physical phone, set `EMULATOR_HOST=<computer LAN IP>`.
- The emulator scripts refuse any project that is not `demo-*`, so a dev build cannot write to the live project.
- The demo accounts and password are in the web repo's `docs/demo.md` (emulator only).
- `node scripts/emulator-simulate-ack.mjs <aquariumId> done` acknowledges the latest command, as the firmware will. This is emulator only.

Full build steps, including the production APK and `google-services.json`, are in [`docs/build-android.md`](docs/build-android.md).

## Environment variables (names only)

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID`, `_MEASUREMENT_ID`, `_DATABASE_URL` | Public Firebase web config (same values as the web app) |
| `EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION` | Optional; default `asia-southeast1` (where every function is deployed) |
| `EXPO_PUBLIC_USE_FIREBASE_EMULATORS` | `true` only for emulator builds (set by the scripts) |
| `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST` | Emulator host; default `10.0.2.2` on Android |
| `EXPO_PUBLIC_MFA_TOTP_ENABLED` | Turns on TOTP enrollment against a real project (Identity Platform) |
| `EXPO_PUBLIC_MFA_TOTP_MOCK` | Emulator-only TOTP mock (code `123456`) |
| `EXPO_PUBLIC_INVITE_BASE_URL` | Web origin used in shared invite links (`https://…/invite/<token>`) |
| `GOOGLE_SERVICES_JSON` | Build-time path to the Android `google-services.json` (never committed; `secrets/` also works) |

Never commit `.env`, `google-services.json`, `GoogleService-Info.plist`, service accounts, keystores or tokens. `.gitignore` covers them.

## Checks

```bash
npm run typecheck
npm run lint
npm test                                   # Jest: mobile-only logic
cd ../smart-aqua-pro-v1 && npm run test:mobile-parity \
  && node --experimental-strip-types --test tests/integration/monitoring-assessment-parity.test.mjs
```

## Roles

- **Owner:** every tank of the organization; profile, thresholds and schedules; team and invites; device claiming.
- **Caretaker:** only assigned tanks; monitoring, alerts, recommendations, device commands and maintenance logging; no profile, threshold or schedule editing. The Firestore and RTDB rules enforce this, not just the UI.
- **Platform administrator:** a read-only account and aquarium directory. The rules editor and org admin are web-only.

## Hardware

Everything that depends on the ESP32 still needs physical verification: sensor accuracy, relay switching, command acknowledgements from real firmware, and power-interruption detection.
