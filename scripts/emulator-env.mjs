#!/usr/bin/env node
// Runs an Expo command against the web repo's Firebase emulators
// (`npm run demo` in ../smart-aqua-pro-v1). EMULATOR ONLY: the project id must
// be demo-*, so the app can never reach the live practice-smartaqua project.
//
//   node scripts/emulator-env.mjs start              # Metro for the dev build
//   node scripts/emulator-env.mjs run:android        # build + install the dev build
//   EMULATOR_HOST=192.168.1.20 node scripts/emulator-env.mjs start   # physical phone (host LAN IP)
//   node scripts/emulator-env.mjs start --mfa-mock   # emulator-only TOTP mock (code 123456)
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const mfaMock = args.includes('--mfa-mock');
const expoArgs = args.filter((arg) => arg !== '--mfa-mock');
const projectId = process.env.EMULATOR_PROJECT_ID || 'demo-smartaqua';
if (!projectId.startsWith('demo-')) {
  console.error(`Refusing "${projectId}": the emulator build only uses demo-* projects.`);
  process.exit(1);
}

// process.env wins over .env, so a live .env is never used by this command.
const env = {
  ...process.env,
  EXPO_PUBLIC_USE_FIREBASE_EMULATORS: 'true',
  EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: process.env.EMULATOR_HOST || '',
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: projectId,
  EXPO_PUBLIC_FIREBASE_API_KEY: 'demo-key',
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
  EXPO_PUBLIC_FIREBASE_DATABASE_URL: `https://${projectId}-default-rtdb.firebaseio.com`,
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
  EXPO_PUBLIC_FIREBASE_APP_ID: '1:000000000000:android:demo',
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
  EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID: '',
  EXPO_PUBLIC_MFA_TOTP_MOCK: mfaMock ? 'true' : 'false',
  EXPO_PUBLIC_INVITE_BASE_URL: process.env.EXPO_PUBLIC_INVITE_BASE_URL || 'http://localhost:3000',
};

const child = spawn('npx', ['expo', ...expoArgs], { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 0));
