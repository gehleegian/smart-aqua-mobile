// FR15 native push. The backend sends through FCM (Admin SDK sendEach), so the
// app registers the NATIVE device token (getDevicePushTokenAsync), never an
// Expo push token. Stored like the web's tokens at
// users/{uid}/fcmTokens/{sha256(token)[:40]}. Permission is requested only from
// a "Turn on alerts" tap, never on launch.
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';

import { auth, db } from '@/firebase';
import { usingEmulators } from '@/firebase-emulators';
import { routeForPage } from '@/utils/notification-routes';

export type PushPlatform = 'android' | 'ios';
export type PushAvailability =
  | { available: true }
  | { available: false; reason: 'not-a-device' | 'not-configured' | 'expo-go' | 'ios-needs-apns' | 'denied' };

const nativePushConfigured = Boolean(Constants.expoConfig?.extra?.nativePushConfigured);
const preferenceKey = (uid: string) => `smartaqua-push:${uid}`;

// Importing expo-notifications itself can throw in Android Expo Go (SDK 53+).
// Keep the rest of the app usable there; load native push only in a native build.
async function notifications() {
  // Metro supports a deferred require; unlike a top-level import it does not
  // execute Expo Go's unsupported native push module during app startup.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof import('expo-notifications');
}

export async function tokenId(token: string) {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
  return digest.slice(0, 40);
}

export function pushPlatform(): PushPlatform {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

export async function pushAvailability(): Promise<PushAvailability> {
  // An emulator-only placeholder token lets the functions emulator write its
  // dev_notification_outbox (no google-services.json is needed for that).
  if (Constants.executionEnvironment === 'storeClient') return { available: false, reason: 'expo-go' };
  if (usingEmulators) return { available: true };
  if (Platform.OS === 'ios') return { available: false, reason: 'ios-needs-apns' };
  if (!nativePushConfigured) return { available: false, reason: 'not-configured' };
  if (!Device.isDevice && Platform.OS !== 'android') return { available: false, reason: 'not-a-device' };
  const { status, canAskAgain } = await (await notifications()).getPermissionsAsync();
  // Android 13+ can report denied before the first prompt, or after a denial
  // that is still requestable. Only send the user to OS settings if Android
  // says another prompt is not allowed.
  if (status === 'denied' && canAskAgain === false) return { available: false, reason: 'denied' };
  return { available: true };
}

export const PUSH_UNAVAILABLE_TEXT: Record<Exclude<PushAvailability, { available: true }>['reason'], string> = {
  'expo-go': 'Expo Go cannot receive Android remote push. Install the SmartAqua development build or APK, then turn on alerts there.',
  'not-a-device': 'Push notifications need a phone or an emulator with Google Play services.',
  'not-configured': 'Push is not configured in this build (google-services.json was not provided). Alerts still appear in the app.',
  'ios-needs-apns': 'iOS push needs an Apple Developer account and an APNs key, which this project does not have yet. Alerts still appear in the app.',
  denied: 'Notifications are blocked for SmartAqua Pro. Allow them in the phone settings.',
};

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  const Notifications = await notifications();
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Aquarium alerts',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

async function nativeToken(): Promise<string> {
  if (usingEmulators && !nativePushConfigured) {
    // EMULATOR ONLY. Not a real FCM token: it only makes the functions emulator
    // address this device in dev_notification_outbox.
    return `emulator-outbox-${auth?.currentUser?.uid ?? 'user'}-${Platform.OS}`;
  }
  const token = await (await notifications()).getDevicePushTokenAsync();
  if (typeof token.data !== 'string' || !token.data) throw new Error('This phone did not give a push token.');
  return token.data;
}

async function saveToken(token: string, uid = auth?.currentUser?.uid) {
  if (!uid || !db) throw new Error('You must be signed in.');
  const ref = doc(db, 'users', uid, 'fcmTokens', await tokenId(token));
  const existing = await getDoc(ref);
  const now = Date.now();
  if (auth?.currentUser?.uid !== uid) throw new Error('Account changed. Please turn on alerts again.');
  await setDoc(ref, {
    token,
    platform: pushPlatform(),
    userAgent: `SmartAqua Pro app on ${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${String(Platform.Version)}`.slice(0, 120),
    createdAt: existing.exists() && typeof existing.get('createdAt') === 'number' ? existing.get('createdAt') : now,
    lastSeenAt: now,
  });
}

/** Call ONLY from a tap ("Turn on alerts"): asks permission, gets the native FCM token, stores it. */
export async function enablePush() {
  const uid = auth?.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in.');
  const availability = await pushAvailability();
  if (!availability.available) throw new Error(PUSH_UNAVAILABLE_TEXT[availability.reason]);
  await ensureAndroidChannel();
  const permission = await (await notifications()).requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications were not allowed. You can allow them in the phone settings.');
  const token = await nativeToken();
  await saveToken(token, uid);
  await AsyncStorage.setItem(preferenceKey(uid), 'on');
  return token;
}

/** On app start: if alerts are already on here, refresh lastSeenAt (and the token if it rotated). No prompt. */
export async function refreshPushToken(rotatedToken?: string) {
  const uid = auth?.currentUser?.uid;
  if (!uid || await AsyncStorage.getItem(preferenceKey(uid)) === 'off') return;
  if (!(await pushAvailability()).available) return;
  const { granted } = await (await notifications()).getPermissionsAsync();
  if (!granted) return;
  await ensureAndroidChannel();
  // Android emits a token event even for getDevicePushTokenAsync(). Reusing the
  // event's token avoids a get-token → event → get-token recursion.
  await saveToken(rotatedToken || await nativeToken(), uid);
}

export async function disablePush() {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db) return;
  await AsyncStorage.setItem(preferenceKey(uid), 'off');
  if (!(await pushAvailability()).available) return;
  const token = await nativeToken().catch(() => '');
  if (token) await deleteDoc(doc(db, 'users', uid, 'fcmTokens', await tokenId(token)));
}

export async function pushEnabledHere() {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db || !(await pushAvailability()).available ||
    await AsyncStorage.getItem(preferenceKey(uid)) === 'off' ||
    !(await (await notifications()).getPermissionsAsync()).granted) return false;
  const token = await nativeToken();
  if (auth?.currentUser?.uid !== uid) return false;
  return (await getDoc(doc(db, 'users', uid, 'fcmTokens', await tokenId(token)))).exists();
}

/** The functions send data { kind, notificationId, page, aquariumId?, alertId?, recommendationId? }. */
export function routeForNotificationData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const { page, aquariumId } = data as Record<string, unknown>;
  if (typeof page === 'string') return routeForPage(page, aquariumId);
  const fallback = routeForPage('', aquariumId);
  return fallback !== '/inbox' || notificationIdFromData(data) ? fallback : null;
}

export function notificationIdFromData(data: unknown): string | null {
  const id = (data as Record<string, unknown> | null | undefined)?.notificationId;
  return typeof id === 'string' && /^[^/]{1,512}$/.test(id) ? id : null;
}
