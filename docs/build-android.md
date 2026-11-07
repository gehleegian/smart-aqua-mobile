# Android build (defense)

The build is a local Gradle **release** APK with the JS bundle embedded. It needs no EAS account and is never published to a store. The APK is signed with the Expo template's debug key, which is fine for installing on the defense phone or emulator but not for a store upload.

## 0. One-time tools (macOS, Apple Silicon)

| Tool | How |
|---|---|
| Node 20+ and npm | already used by both repos |
| JDK 17 or 21 | `brew install openjdk@21`, then `export JAVA_HOME=/opt/homebrew/opt/openjdk@21` |
| Android SDK (command line) | `brew install --cask android-commandlinetools` |
| SDK packages | `sdkmanager --sdk_root="$HOME/Library/Android/sdk" "platform-tools" "emulator" "platforms;android-36" "build-tools;36.0.0" "system-images;android-36;google_apis;arm64-v8a"`. Gradle downloads the NDK and CMake versions it needs on the first build |
| Emulator (AVD) | `avdmanager create avd -n smartaqua_api36 -k "system-images;android-36;google_apis;arm64-v8a" -d pixel_7` |

Then:

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$JAVA_HOME/bin:$PATH"
```

Disk used here: about 6 GB for the SDK, plus the Gradle cache (`~/.gradle`).

## 1. Emulator APK (talks to the web repo's emulators)

```bash
# terminal 1: web repo
cd ../smart-aqua-pro-v1 && npm run demo -- --mfa-mock

# terminal 2: this repo
npm ci
node scripts/build-apk.mjs emulator          # → dist/smartaqua-pro-emulator.apk
emulator -avd smartaqua_api36 &              # or plug in a phone
adb install -r dist/smartaqua-pro-emulator.apk
```

- The Android emulator reaches the computer at `10.0.2.2`, which is the default.
- On a **physical phone** on the same Wi-Fi, build with the computer's LAN IP: `EMULATOR_HOST=192.168.1.20 node scripts/build-apk.mjs emulator`. The emulator suite must listen on that interface (see the web repo's `firebase.json`, `host`).
- `scripts/build-apk.mjs` refuses any project id that is not `demo-*`. This build can never reach the live `practice-smartaqua` project.
- Cleartext HTTP is enabled only in emulator builds, because the emulators are plain HTTP.

## 2. Production APK (live project; only when the team decides)

1. Fill in a local `.env` from `.env.example` with the **public** Firebase web config of the project.
2. For push, download the Android app's `google-services.json` from the Firebase console and either put it at `secrets/google-services.json` (gitignored) or point to it with `GOOGLE_SERVICES_JSON=/path/to/google-services.json`. Register the package name as `com.smartaqua.pro`.
3. Build:

```bash
node scripts/build-apk.mjs production        # → dist/smartaqua-pro-production.apk
```

Without `google-services.json` the app still builds and runs, but "Turn on alerts" explains that push is not configured.

## 3. Development build (live reload)

```bash
npm run android:emulator     # expo run:android against the emulators (dev client)
npm run start:emulator       # Metro only, if the dev client is already installed
```

## 4. Demo helpers (emulator only)

- **Simulated command ack.** The demo device does not acknowledge commands yet, so this writes `devices/<aquariumId>/commandAck/latest` for the latest command, the way the ESP32 will:
  `node scripts/emulator-simulate-ack.mjs <aquariumId> done` (or `failed`).
- **Push outbox.** On the emulator the functions write `dev_notification_outbox/*` instead of calling FCM. Read it in the Emulator UI (Firestore) at http://127.0.0.1:4000.
- **Deep links:**
  - `adb shell am start -a android.intent.action.VIEW -d "smartaqua://invite/<token>"`
  - `adb shell am start -a android.intent.action.VIEW -d "smartaqua://claim?d=<deviceId>&c=<code>"`
  - `adb shell am start -a android.intent.action.VIEW -d "smartaqua://tank/<aquariumId>"` (the route a notification tap opens)

## Troubleshooting: "No live data" on the emulator while the demo device is running
Telemetry is stamped with the Firebase server time; the app corrects for the phone's clock with the
RTDB `.info/serverTimeOffset` measured when it connects. A busy Mac can make the **Android emulator's
clock drift** tens of seconds after that, and a reading that looks like it comes from the future is
treated as unavailable (shared rule, same as the web). Force-stop and reopen the app so the offset is
measured again (and, if it keeps drifting, cold-boot the emulator):

```bash
adb shell am force-stop com.smartaqua.pro && adb shell am start -n com.smartaqua.pro/.MainActivity
```

Real phones keep their clock in sync over the network, so this is an emulator-only effect.

## iOS
iOS builds the same code, but push needs an Apple Developer account and an APNs key. The Firestore rule for `fcmTokens.platform` also needs `ios` added in the web repo. Both are marked "requires an APNs key" in `docs/parity.md`. Android is the defense target.
