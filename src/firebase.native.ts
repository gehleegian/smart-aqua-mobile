import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ReactNativeAuth from '@firebase/auth';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';

import { firebaseApp, firebaseConfigurationError } from './firebase-config';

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
  ? getFunctions(firebaseApp, 'us-central1')
  : null;
export { firebaseConfigurationError };
