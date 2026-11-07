import { Platform } from 'react-native';
import { connectAuthEmulator, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, type Database } from 'firebase/database';
import { connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { connectFunctionsEmulator, type Functions } from 'firebase/functions';
import { connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';

// Local development only: EXPO_PUBLIC_USE_FIREBASE_EMULATORS=true points the
// app at the web repo's Emulator Suite (`npm run demo`, ports from its
// firebase.json). Never set it in a production build.
export const usingEmulators = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === 'true';

/** 10.0.2.2 is the Android emulator's alias for the host; a physical phone needs the host's LAN IP. */
export function emulatorHost() {
  const configured = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST?.trim();
  if (configured) return configured;
  return Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
}

const flag = '__smartAquaEmulatorsConnected';

export function connectEmulators(services: {
  auth: Auth | null;
  db: Firestore | null;
  rtdb: Database | null;
  functions: Functions | null;
  storage: FirebaseStorage | null;
}) {
  const store = globalThis as Record<string, unknown>;
  if (!usingEmulators || store[flag]) return;
  store[flag] = true;
  const host = emulatorHost();
  if (services.auth) connectAuthEmulator(services.auth, `http://${host}:9099`, { disableWarnings: true });
  if (services.db) connectFirestoreEmulator(services.db, host, 8080);
  if (services.rtdb) connectDatabaseEmulator(services.rtdb, host, 9000);
  if (services.functions) connectFunctionsEmulator(services.functions, host, 5001);
  if (services.storage) connectStorageEmulator(services.storage, host, 9199);
}
