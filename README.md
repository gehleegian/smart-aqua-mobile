# SmartAqua Pro Mobile

SmartAqua Pro is an IoT-based aquarium monitoring and automation system with rule-based prescriptive analytics, scoped to small freshwater goldfish aquariums. This repository is its Android app, built with Expo and React Native. It shares Firebase data, the organization model, Cloud Functions and **the same IF-THEN rule engine** with the web dashboard in [`smart-aqua-pro-v1`](https://github.com/gehleegian/smart-aqua-pro-v1).

- Thresholds and rules are loaded from Firestore (`species`, `rules`), never bundled. There is no machine learning.
- Classification (Normal / Warning / Critical) and recommendations come from the server; the phone runs the same engine only as a fallback.
- The app never generates sensor telemetry. Missing or invalid readings show as unavailable or "Sensor error".

## Features

**All users**
- Sign up, sign in, email verification, forgot password, forced change of a temporary password, two-step verification (TOTP, needs a project with it enabled)
- Inbox of notifications with unread badge and mark read / unread
- Light and dark appearance; resumes the last viewed screen

**Owner** (every aquarium of the organization)
- Claim a device by QR code or ID and code, Wi-Fi help step, setup wizard (dimensions, volume, filter, fish, bioload, thresholds)
- Aquarium list and live readings: temperature, pH, TDS, turbidity, water level, power status
- Condition classification, assessment limits and calibration notes, history charts (24 h / 7 d / 30 d)
- Prescriptive recommendations (apply or dismiss), maintenance logging and history, next cleaning
- Alerts with date filter; push notifications and alert preferences
- Feeder, filter and light control with command status and history; schedule editing
- Reports: generate, view, PDF / CSV download and share
- Edit aquarium profile and thresholds
- Team: invite caretakers, assign aquariums, promote or demote, remove, revoke invites

**Caretaker** (assigned aquariums only)
- Accept an invite, monitor readings, condition, history, alerts and recommendations
- Send device commands, log maintenance, use reports
- Views schedules but cannot edit schedules, profiles or thresholds, or manage the team. Firebase security rules enforce this, not only the UI.

**Admin view** (platform administrator, read-only)
- Directory of accounts and their aquariums
- Device inventory with search, connection filter and equipment status
- Rules editor, organization administration and audit log are web-only

A feature-by-feature comparison with the web is in [`docs/parity.md`](docs/parity.md).

## Tech stack

- Expo SDK 57, React Native 0.86, React 19, expo-router, TypeScript
- Firebase: Authentication, Cloud Firestore, Realtime Database, Cloud Functions, Cloud Storage, Cloud Messaging
- Jest (jest-expo), ESLint; local Gradle builds (no EAS)

## System requirements

- **To use the app:** Android 7.0 (API 24) or newer and an internet connection
- **To develop:** Node.js 24 and npm 11 (built with Node 24.15.0, npm 11.12.1); Android SDK and JDK for native builds (see [`docs/build-android.md`](docs/build-android.md))

## Installation

1. On the phone, download [SmartAquaPro-v1.0.0.apk](https://github.com/gehleegian/smart-aqua-pro-v1/releases/download/apk-v1.0.0-2/SmartAquaPro-v1.0.0.apk).
2. Open it and, if Android asks, allow the browser or file manager to install unknown apps.
3. Tap **Install**, open SmartAqua Pro and sign in.

If a build signed with a different key is already installed, uninstall it first.

## Development setup

```bash
git clone https://github.com/gehleegian/smart-aqua-mobile.git
cd smart-aqua-mobile
npm ci
cp .env.example .env     # only for a real project; emulator scripts don't need it
```

For push notifications, download `google-services.json` (package `com.smartaqua.pro`) from the Firebase console to `secrets/google-services.json` (gitignored), or point `GOOGLE_SERVICES_JSON` to it.

## Run locally

### Expo Go

Keep the existing Firebase environment configuration. From the repository root:

```bash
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

### Web repo emulators (recommended)

```bash
# 1. web repo: emulators + seeded demo org "Davao Pet Shop"
cd ../smart-aqua-pro-v1 && npm run demo -- --mfa-mock

# 2. this repo: build and install the dev client on the Android emulator or phone
npm run android:emulator
#    or a standalone APK with the bundle embedded (no Metro):
node scripts/build-apk.mjs emulator && adb install -r dist/smartaqua-pro-v1.0.0-2-emulator.apk
```

- Android emulator → host is `10.0.2.2` (the default). On a physical phone, set `EMULATOR_HOST=<computer LAN IP>`.
- The emulator scripts refuse any project that is not `demo-*`, so a dev build cannot write to the live project.
- The demo accounts and password are in the web repo's `docs/demo.md` (emulator only).
- `node scripts/emulator-simulate-ack.mjs <aquariumId> done` acknowledges the latest command, as the firmware will. This is emulator only.

Full build steps, including the production APK and `google-services.json`, are in [`docs/build-android.md`](docs/build-android.md).

### Environment variables (names only)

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

## Build the release APK

Release signing needs these environment variables (keystore outside the repo), plus `ANDROID_HOME`:
`SMARTAQUA_RELEASE_STORE_FILE`, `SMARTAQUA_RELEASE_STORE_PASSWORD`, `SMARTAQUA_RELEASE_KEY_ALIAS`, `SMARTAQUA_RELEASE_KEY_PASSWORD`.

```bash
node scripts/build-apk.mjs production   # → dist/smartaqua-pro-v<version>-<versionCode>.apk
```

Keystore setup and verification are in [`docs/build-android.md`](docs/build-android.md).

## Tests

```bash
npm run typecheck
npm run lint
npm test
cd ../smart-aqua-pro-v1 && npm run test:mobile-parity \
  && node --experimental-strip-types --test tests/integration/monitoring-assessment-parity.test.mjs
```

## Related links

- Web app: <https://smartaqua-pro.vercel.app>
- Web repository: <https://github.com/gehleegian/smart-aqua-pro-v1>

## Team

Davao del Norte State College

| Name | Role |
|---|---|
| Wendyl Ziv S. Arellano | Backend Developer |
| Dennis Mark L. Jamero | Lead Developer |
| Gian Carlo R. Marin | IoT & Hardware |

## Hardware

Everything that depends on the ESP32 still needs physical verification: sensor accuracy, relay switching, command acknowledgements from real firmware, and power-interruption detection.
