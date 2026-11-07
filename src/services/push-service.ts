// FR15 native push. The backend sends through FCM (Admin SDK sendEach), so the
// app registers the NATIVE device token (getDevicePushTokenAsync), never an
// Expo push token. Stored like the web's tokens at
// users/{uid}/fcmTokens/{sha256(token)[:40]}. Permission is requested only from
// a "Turn on alerts" tap, never on launch.
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';

import { auth, db } from '@/firebase';
import { usingEmulators } from '@/firebase-emulators';

export type PushPlatform = 'android' | 'ios';
export type PushAvailability =
  | { available: true }
  | { available: false; reason: 'not-a-device' | 'not-configured' | 'ios-needs-apns' | 'denied' };

const nativePushConfigured = Boolean(Constants.expoConfig?.extra?.nativePushConfigured);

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
  if (usingEmulators) return { available: true };
  if (Platform.OS === 'ios') return { available: false, reason: 'ios-needs-apns' };
  if (!nativePushConfigured) return { available: false, reason: 'not-configured' };
  if (!Device.isDevice && Platform.OS !== 'android') return { available: false, reason: 'not-a-device' };
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'denied') return { available: false, reason: 'denied' };
  return { available: true };
}

export const PUSH_UNAVAILABLE_TEXT: Record<Exclude<PushAvailability, { available: true }>['reason'], string> = {
  'not-a-device': 'Push notifications need a phone or an emulator with Google Play services.',
  'not-configured': 'Push is not configured in this build (google-services.json was not provided). Alerts still appear in the app.',
  'ios-needs-apns': 'iOS push needs an Apple Developer account and an APNs key, which this project does not have yet. Alerts still appear in the app.',
  denied: 'Notifications are blocked for SmartAqua Pro. Allow them in the phone settings.',
};

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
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
  const token = await Notifications.getDevicePushTokenAsync();
  if (typeof token.data !== 'string' || !token.data) throw new Error('This phone did not give a push token.');
  return token.data;
}

async function saveToken(token: string) {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db) throw new Error('You must be signed in.');
  const ref = doc(db, 'users', uid, 'fcmTokens', await tokenId(token));
  const existing = await getDoc(ref);
  const now = Date.now();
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
  const availability = await pushAvailability();
  if (!availability.available) throw new Error(PUSH_UNAVAILABLE_TEXT[availability.reason]);
  await ensureAndroidChannel();
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications were not allowed. You can allow them in the phone settings.');
  const token = await nativeToken();
  await saveToken(token);
  return token;
}

/** On app start: if alerts are already on here, refresh lastSeenAt (and the token if it rotated). No prompt. */
export async function refreshPushToken() {
  if (!(await pushAvailability()).available) return;
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  await saveToken(await nativeToken());
}

export async function disablePush() {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db) return;
  const token = await nativeToken().catch(() => '');
  if (token) await deleteDoc(doc(db, 'users', uid, 'fcmTokens', await tokenId(token)));
}

export async function pushEnabledHere() {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** The functions send data { kind, aquariumId, alertId?, recommendationId? }: open that tank. */
export function routeForNotificationData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const aquariumId = (data as Record<string, unknown>).aquariumId;
  return typeof aquariumId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(aquariumId)
    ? `/tank/${aquariumId}`
    : null;
}
