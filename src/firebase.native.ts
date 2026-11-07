import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ReactNativeAuth from '@firebase/auth';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

import { firebaseApp, firebaseConfigurationError } from './firebase-config';
import { connectEmulators } from './firebase-emulators';

const getReactNativePersistence = (
  ReactNativeAuth as unknown as {
    getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
  }
).getReactNativePersistence;

function createNativeAuth(): Auth | null {
  if (!firebaseApp) {
    return null;
  }

  try {
    return initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth = createNativeAuth();
export const db: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;
export const rtdb: Database | null = firebaseApp ? getDatabase(firebaseApp) : null;
export const functions: Functions | null = firebaseApp
  ? getFunctions(firebaseApp, process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION || 'asia-southeast1')
  : null;
// Report PDFs and CSVs; access is decided by the web repo's storage.rules.
export const storage: FirebaseStorage | null = firebaseApp ? getStorage(firebaseApp) : null;
connectEmulators({ auth, db, rtdb, functions, storage });
export { firebaseConfigurationError };
