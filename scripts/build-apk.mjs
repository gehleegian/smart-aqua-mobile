#!/usr/bin/env node
// Local Gradle release build of an installable APK (no EAS, no store).
//
//   node scripts/build-apk.mjs emulator     # talks to the web repo's demo emulators (10.0.2.2)
//   node scripts/build-apk.mjs production   # uses the EXPO_PUBLIC_FIREBASE_* values from .env
//   add --skip-prebuild to reuse android/ after JS-only changes
//
// EXPO_PUBLIC_* values are inlined into the JS bundle at build time, so the
// target is chosen here. Emulator APKs use the template debug key; production
// APKs must be signed with the release keystore (SMARTAQUA_RELEASE_*, outside git).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { apkFileName } from './app-version.js';

const target = process.argv[2];
// --skip-prebuild reuses android/ (faster rebuilds after JS-only changes).
const skipPrebuild = process.argv.includes('--skip-prebuild');
if (target !== 'emulator' && target !== 'production') {
  console.error('Usage: node scripts/build-apk.mjs emulator|production');
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, '..');
const env = { ...process.env, NODE_ENV: 'production' };
if (target === 'emulator') {
  const projectId = process.env.EMULATOR_PROJECT_ID || 'demo-smartaqua';
  if (!projectId.startsWith('demo-')) throw new Error('Emulator builds only use demo-* projects.');
  Object.assign(env, {
    EXPO_PUBLIC_USE_FIREBASE_EMULATORS: 'true',
    EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: process.env.EMULATOR_HOST || '',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: projectId,
    EXPO_PUBLIC_FIREBASE_API_KEY: 'demo-key',
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
    EXPO_PUBLIC_FIREBASE_DATABASE_URL: `https://${projectId}-default-rtdb.firebaseio.com`,
    EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
    EXPO_PUBLIC_FIREBASE_APP_ID: '1:000000000000:android:demo',
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
    EXPO_PUBLIC_MFA_TOTP_MOCK: process.env.EXPO_PUBLIC_MFA_TOTP_MOCK || 'true',
    EXPO_PUBLIC_INVITE_BASE_URL: process.env.EXPO_PUBLIC_INVITE_BASE_URL || 'http://localhost:3000',
  });
} else {
  env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = 'false';
  env.EXPO_PUBLIC_MFA_TOTP_MOCK = 'false';
  // A production APK is never signed with the debug key (plugins/with-release-signing.js).
  const signing = ['SMARTAQUA_RELEASE_STORE_FILE', 'SMARTAQUA_RELEASE_STORE_PASSWORD', 'SMARTAQUA_RELEASE_KEY_ALIAS', 'SMARTAQUA_RELEASE_KEY_PASSWORD'];
  const missing = signing.filter((name) => !process.env[name]);
  if (missing.length) {
    console.error(`Production build needs the release keystore. Missing: ${missing.join(', ')} (docs/build-android.md §2).`);
    process.exit(1);
  }
  const storeFile = process.env.SMARTAQUA_RELEASE_STORE_FILE;
  if (!path.isAbsolute(storeFile) || !existsSync(storeFile)) {
    console.error('SMARTAQUA_RELEASE_STORE_FILE must be an absolute path to an existing keystore outside the repo.');
    process.exit(1);
  }
  if (path.resolve(storeFile).startsWith(root + path.sep)) {
    console.error('The release keystore must live outside the repo (e.g. ~/.smartaqua-keys/).');
    process.exit(1);
  }
}

const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, env, stdio: 'inherit' });
// Regenerate android/ for this target (cleartext only for emulator builds, google-services.json if present).
if (!skipPrebuild) run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install']);
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', ['assembleRelease'], path.join(root, 'android'));

const built = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
if (!existsSync(built)) throw new Error(`APK not found at ${built}`);
mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', apkFileName(target));
copyFileSync(built, out);
console.log(`\nAPK: ${out}`);
