import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { auth } from '@/firebase';
import { disablePush, enablePush, pushAvailability, pushEnabledHere, refreshPushToken } from '@/services/push-service';

jest.mock('expo-constants', () => ({ __esModule: true, default: {
  expoConfig: { extra: { nativePushConfigured: true } }, executionEnvironment: 'bare',
} }));
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digestStringAsync: async () => 'a'.repeat(64) }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ data: 'native-fcm-token', type: 'android' })),
  setNotificationChannelAsync: jest.fn(async () => {}), AndroidImportance: { HIGH: 4 },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android', Version: 35 } }));
jest.mock('@/firebase', () => ({ auth: { currentUser: { uid: 'owner-a' } }, db: {} }));
jest.mock('@/firebase-emulators', () => ({ usingEmulators: false }));
jest.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...parts: string[]) => parts.join('/'),
  getDoc: jest.fn(), setDoc: jest.fn(), deleteDoc: jest.fn(),
}));

const records = new Map<string, Record<string, unknown>>();

beforeEach(async () => {
  jest.clearAllMocks(); records.clear(); await AsyncStorage.clear();
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true, status: 'granted', canAskAgain: true } as never);
  Object.assign(auth!, { currentUser: { uid: 'owner-a' } });
  Object.assign(Constants, { executionEnvironment: 'bare' });
  jest.mocked(getDoc).mockImplementation(async ref => ({
    exists: () => records.has(String(ref)), get: (key: string) => records.get(String(ref))?.[key],
  }) as never);
  jest.mocked(setDoc).mockImplementation(async (ref, data) => { records.set(String(ref), data as Record<string, unknown>); });
  jest.mocked(deleteDoc).mockImplementation(async ref => { records.delete(String(ref)); });
});

it('explains Expo Go instead of claiming push is configured', async () => {
  Object.assign(Constants, { executionEnvironment: 'storeClient' });
  expect(await pushAvailability()).toEqual({ available: false, reason: 'expo-go' });
  await expect(enablePush()).rejects.toThrow('Expo Go');
  expect(Notifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
});

it('permission alone does not mean the native token was registered', async () => {
  expect(await pushEnabledHere()).toBe(false);
  expect(setDoc).not.toHaveBeenCalled();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});

it('keeps the permission request available when Android reports denied but can still ask', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, status: 'denied', canAskAgain: true } as never);
  expect(await pushAvailability()).toEqual({ available: true });
  await enablePush();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(records.size).toBe(1);
});

it('reports OS settings recovery only when permission is denied and cannot be requested again', async () => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, status: 'denied', canAskAgain: false } as never);
  expect(await pushAvailability()).toEqual({ available: false, reason: 'denied' });
  await expect(enablePush()).rejects.toThrow('phone settings');
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(records.size).toBe(0);
});

it('saves the native FCM token for the signed-in owner after channel setup', async () => {
  await enablePush();
  expect(await pushEnabledHere()).toBe(true);
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', { name: 'Aquarium alerts', importance: 4 });
  const [[path, data]] = records;
  expect(path).toBe(`users/owner-a/fcmTokens/${'a'.repeat(40)}`);
  expect(data.token).toBe('native-fcm-token');
  expect(data.platform).toBe('android');
  expect(Object.keys(data).sort()).toEqual(['createdAt', 'lastSeenAt', 'platform', 'token', 'userAgent']);
});

it('turning off deletes registration and survives startup refresh without prompting', async () => {
  await enablePush(); await disablePush();
  const calls = jest.mocked(Notifications.getDevicePushTokenAsync).mock.calls.length;
  await refreshPushToken();
  expect(await pushEnabledHere()).toBe(false);
  expect(records.size).toBe(0);
  expect(Notifications.getDevicePushTokenAsync).toHaveBeenCalledTimes(calls);
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  await enablePush();
  expect(await pushEnabledHere()).toBe(true);
});

it('refresh creates the channel and preserves token creation time without another prompt', async () => {
  await enablePush(); const [data] = records.values(); data.createdAt = 123;
  await refreshPushToken();
  expect([...records.values()][0].createdAt).toBe(123);
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(2);
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

it('a failed database save never reports registration as enabled', async () => {
  jest.mocked(setDoc).mockRejectedValueOnce(new Error('permission-denied'));
  await expect(enablePush()).rejects.toThrow('permission-denied');
  expect(await pushEnabledHere()).toBe(false);
});

it('a token rotation registers the event token without requesting another token (no event loop)', async () => {
  await refreshPushToken('rotated-fcm-token');
  expect(Notifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
  expect([...records.values()][0].token).toBe('rotated-fcm-token');
});

it('account changes during registration do not save a token for the wrong user', async () => {
  jest.mocked(getDoc).mockImplementationOnce(async () => {
    Object.assign(auth!, { currentUser: { uid: 'owner-b' } });
    return { exists: () => false } as never;
  });
  await expect(enablePush()).rejects.toThrow('Account changed');
  expect(setDoc).not.toHaveBeenCalled();
});
