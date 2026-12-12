# Android build (defense)

The build is a local Gradle **release** APK with the JS bundle embedded. It needs no EAS account and is never published to a store. **Emulator** APKs are signed with the Expo template's debug key. The **production** APK is signed with the team's release keystore, which lives outside git (§2a); `scripts/build-apk.mjs production` refuses to build without it.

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
node scripts/build-apk.mjs emulator          # → dist/smartaqua-pro-v1.0.0-2-emulator.apk
emulator -avd smartaqua_api36 &              # or plug in a phone
adb install -r dist/smartaqua-pro-v1.0.0-2-emulator.apk
```

- The Android emulator reaches the computer at `10.0.2.2`, which is the default.
- On a **physical phone** on the same Wi-Fi, build with the computer's LAN IP: `EMULATOR_HOST=192.168.1.20 node scripts/build-apk.mjs emulator`. The emulator suite must listen on that interface (see the web repo's `firebase.json`, `host`).
- `scripts/build-apk.mjs` refuses any project id that is not `demo-*`. This build can never reach the live `practice-smartaqua` project.
- Cleartext HTTP is enabled only in emulator builds, because the emulators are plain HTTP.

## 2. Production APK (live project)

### 2a. Release keystore (once, kept outside git)

The keystore, its passwords and `google-services.json` live in `~/.smartaqua-keys/`, never in either repo. `plugins/with-release-signing.js` makes Gradle read them from the environment at build time; without `SMARTAQUA_RELEASE_STORE_FILE` a release build falls back to the debug key, and `build-apk.mjs production` stops instead.

```bash
mkdir -p ~/.smartaqua-keys && chmod 700 ~/.smartaqua-keys
# Prompts for the passwords (use a password manager); 25-year validity.
keytool -genkeypair -v -storetype PKCS12 -keystore ~/.smartaqua-keys/smartaqua-release.jks \
  -alias smartaqua-release -keyalg RSA -keysize 4096 -validity 9125 \
  -dname "CN=SmartAqua Pro, O=Davao del Norte State College, C=PH"
chmod 600 ~/.smartaqua-keys/smartaqua-release.jks
```

`~/.smartaqua-keys/release-signing.env` (chmod 600, never committed, never pasted into chat or logs):

```bash
export SMARTAQUA_RELEASE_STORE_FILE="$HOME/.smartaqua-keys/smartaqua-release.jks"
export SMARTAQUA_RELEASE_KEY_ALIAS=smartaqua-release
export SMARTAQUA_RELEASE_STORE_PASSWORD=...   # PKCS12: the key password is the same value
export SMARTAQUA_RELEASE_KEY_PASSWORD=...
export GOOGLE_SERVICES_JSON="$HOME/.smartaqua-keys/google-services.json"
```

**Back up the keystore and both passwords** (e.g. an encrypted password-manager attachment). A lost keystore means an installed app can never be updated in place: every phone would have to uninstall it (and lose its local state) to install a build signed with a new key.

### 2b. Build

1. Fill in a local `.env` from `.env.example` with the **public** Firebase web config of the project (the same values as the web app's `NEXT_PUBLIC_FIREBASE_*`), and `EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION=asia-southeast1`.
2. For push, download the Android app's `google-services.json` from the Firebase console (package `com.smartaqua.pro`) to `~/.smartaqua-keys/google-services.json`; `GOOGLE_SERVICES_JSON` points to it. (`secrets/google-services.json`, gitignored, also works.) Without it the app still builds and runs, but "Turn on alerts" explains that push is not configured.
3. Build and check the signature:

```bash
source ~/.smartaqua-keys/release-signing.env
node scripts/build-apk.mjs production        # → dist/smartaqua-pro-v1.0.0-2.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs dist/smartaqua-pro-v1.0.0-2.apk | grep -E "DN|SHA-256"
```

The certificate DN must be `CN=SmartAqua Pro, …`, not `CN=Android Debug`. The SHA-256 fingerprint is public (it is not a secret) and is what to register in the Firebase console if a feature ever needs it.

Upgrading a phone that has a **debug-signed** build installed: Android refuses to install over it (signature mismatch). Uninstall the old app first (`adb uninstall com.smartaqua.pro`), then `adb install dist/smartaqua-pro-v1.0.0-2.apk`.

### 2c. Handover (Gian or another teammate building the APK)

1. Get the keystore file and its `release-signing.env` from the keystore owner over a private channel (password manager share, or in person on a USB drive). Never by email, chat, the repo or a shared drive folder.
2. Put both in `~/.smartaqua-keys/` on your machine, `chmod 700 ~/.smartaqua-keys` and `chmod 600` the files, and fix the paths in `release-signing.env` to your home directory.
3. Download `google-services.json` from the Firebase console yourself (you need project access) to `~/.smartaqua-keys/`.
4. Build with §2b and check that `apksigner` shows the same SHA-256 fingerprint the keystore owner gives you. A different fingerprint means a different key: stop, do not distribute that APK.
5. Do not generate a new keystore: it would make your APK unable to update the installed app.

## 3. Development build (live reload)

### Live Firebase push testing (Android, not Expo Go)

Expo Go cannot receive Android remote push on SDK 53+. Use a SmartAqua development build. The local `secrets/google-services.json` has been downloaded for the existing `com.smartaqua.pro` Android app in `practice-smartaqua` (gitignored). Keep the native file and `.env` pointed at the same project; app config rejects mismatches.

With an Android phone connected for USB debugging:

```powershell
# Uses the live Firebase values from .env, not the emulator wrapper.
npx expo run:android
# For subsequent JS-only sessions:
npx expo start --dev-client --lan
```

Open the installed **SmartAqua Pro** development app, not Expo Go. Sign in, choose Settings → Turn on alerts, and allow notifications. Android 13+ needs this permission; the app creates its high-importance `default` channel first. A permission grant alone is not considered successful registration: the token document must be saved for the signed-in user. Registration refreshes on launch, resume and token rotation; turning alerts off persists and deletes the token.

If Android reports `denied` but `canAskAgain` is true, **Turn on alerts** remains available to request permission. If another prompt is blocked, Settings keeps the disabled button visible and offers **Open phone settings**; allow notifications under Android's app notification settings, then return to SmartAqua. The app refreshes permission/registration status on resume. Platform admins see an explanation instead of aquarium push controls; recipient roles and authorization are unchanged.

If building without a connected phone, run `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a` from the `android` folder. It produces `android/app/build/outputs/apk/debug/app-debug.apk` for ARM64 phones. This is a **development APK**, requires Metro, and is not a signed production release. Do not uninstall an existing app to work around a signature mismatch without backing up and approving the loss of local app data.

For verification, send one neutral test to the newly registered native token, then confirm a foreground banner and a background notification on that phone. An FCM message ID by itself does not prove receipt. No telemetry or aquarium alert records need to be changed for this test.

### Firebase emulator development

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
