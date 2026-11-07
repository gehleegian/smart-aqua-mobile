#!/usr/bin/env node
// Local Gradle release build of an installable APK (no EAS, no store).
//
//   node scripts/build-apk.mjs emulator     # talks to the web repo's demo emulators (10.0.2.2)
//   node scripts/build-apk.mjs production   # uses the EXPO_PUBLIC_FIREBASE_* values from .env
//   add --skip-prebuild to reuse android/ after JS-only changes
//
// EXPO_PUBLIC_* values are inlined into the JS bundle at build time, so the
// target is chosen here. The APK is signed with the template's debug key: fine
// for installing on the defense phone/emulator, NOT for a store upload.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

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
}

const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, env, stdio: 'inherit' });
// Regenerate android/ for this target (cleartext only for emulator builds, google-services.json if present).
if (!skipPrebuild) run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install']);
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', ['assembleRelease'], path.join(root, 'android'));

const built = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
if (!existsSync(built)) throw new Error(`APK not found at ${built}`);
mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', `smartaqua-pro-${target}.apk`);
copyFileSync(built, out);
console.log(`\nAPK: ${out}`);
