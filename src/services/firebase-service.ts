import {
  createUserWithEmailAndPassword,
  deleteUser,
  getIdToken,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { onValue, ref, set, get, update } from 'firebase/database';
import { getWaterLevelControl, type LevelProfileInput } from '../utils/waterLevelProfile.ts';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { mapTelemetry } from '@/utils/device-telemetry-parser';
import { normalizeDeviceId, validateDeviceId } from '@/utils/device-claim';

import { auth, db, firebaseConfigurationError, functions, rtdb } from '@/firebase';
import type {
  Aquarium,
  AquariumDirectoryEntry,
  AquariumProfileWriteData,
  AutomationSettings,
  DeviceCommandType,
  DeviceControlProfile,
  DeviceTelemetry,
  ManualSystemStatus,
  SystemField,
  UserProfile,
  UserRole,
} from '@/types/domain';
import {
  calculateAquariumBioload,
  readFishWeights,
} from '@/utils/aquarium-profile';

const DIRECTORY_COLLECTION = 'aquarium_directory';
const DIRECTORY_SCHEMA_VERSION = 3;

function requireFirebase() {
  if (!auth || !db) {
    throw new Error(firebaseConfigurationError || 'Firebase is unavailable.');
  }

  return { auth, db };
}

function readString(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function readNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

function readFiltrationPresence(data: Record<string, unknown>) {
  if (typeof data.hasFiltrationSystem === 'boolean') {
    return data.hasFiltrationSystem;
  }

  return typeof data.filtrationSetup === 'string' && data.filtrationSetup.trim()
    ? true
    : undefined;
}

function readStringArray(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) return fallback;
  const result = value.filter(
    (item): item is string => typeof item === 'string' && Boolean(item.trim())
  );
  return result.length > 0 ? result : fallback;
}

function readDate(value: unknown) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value) {
    const toDate = (value as { toDate?: () => Date }).toDate;
    return typeof toDate === 'function' ? toDate().toISOString() : '';
  }
  return '';
}

function normalizeRole(value: unknown): UserRole {
  return value === 'Admin' ? 'Admin' : 'User';
}

function mapUser(id: string, data: Record<string, unknown>): UserProfile {
  return {
    id,
    name: readString(data.full_name, readString(data.name, 'Unnamed user')),
    email: readString(data.email),
    role: normalizeRole(data.role),
    accountStatus: data.account_status === 'inactive' ? 'inactive' : 'active',
    createdAt: readDate(data.created_at || data.createdAt) || undefined,
  };
}

function mapAutomationSettings(data: Record<string, unknown>): AutomationSettings | undefined {
  const value = data.automationSettings;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;

  const settings = value as Record<string, unknown>;
  const legacyFeedingTime = readString(settings.feedingTime, '08:00');

  return {
    enabled: readBoolean(settings.enabled, true),
    feedingTimes: readStringArray(settings.feedingTimes, [legacyFeedingTime]),
    lightOnTime: readString(settings.lightOnTime, '06:00'),
    lightOffTime: readString(settings.lightOffTime, '22:00'),
    filtrationStartTime: readString(settings.filtrationStartTime, '07:00'),
    filtrationRuntimeHours: readNumber(settings.filtrationRuntimeHours) ?? 8,
  };
}

function mapManualStatus(data: Record<string, unknown>): ManualSystemStatus | undefined {
  const value = data.manualStatus;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;

  const status = value as Record<string, unknown>;
  return {
    feeder: status.feeder === 'Active' ? 'Active' : 'Inactive',
    light: status.light === 'On' ? 'On' : 'Off',
    filter: status.filter === 'Active' ? 'Active' : 'Inactive',
  };
}

function mapAquarium(id: string, data: Record<string, unknown>): Aquarium {
  const fishCount = readNumber(data.fishCount);
  const workingWaterVolumeLiters = readNumber(data.workingWaterVolumeLiters);
  const fishWeightsG = readFishWeights(data.fishWeightsG, fishCount);
  const calculation = calculateAquariumBioload(
    fishWeightsG,
    workingWaterVolumeLiters
  );

  return {
    id,
    name: readString(data.name, 'Unnamed Aquarium'),
    ownerId: readString(data.ownerId),
    ownerName: readString(data.ownerName, 'Unknown Owner'),
    species: Array.isArray(data.species)
      ? data.species.filter((item): item is string => typeof item === 'string')
      : [],
    bioload:
      data.bioload === 'low' || data.bioload === 'medium' || data.bioload === 'high'
        ? data.bioload
        : undefined,
    tankType: typeof data.tankType === 'string' ? data.tankType : undefined,
    tankSizeLiters: readNumber(data.tankSizeLiters),
    tankLengthCm: readNumber(data.tankLengthCm),
    tankWidthCm: readNumber(data.tankWidthCm),
    tankHeightCm: readNumber(data.tankHeightCm),
    workingWaterVolumeLiters,
    hasFiltrationSystem: readFiltrationPresence(data),
    filtrationSetup:
      typeof data.filtrationSetup === 'string' ? data.filtrationSetup : undefined,
    fishCount,
    fishWeightsG,
    totalFishBiomassG: calculation?.totalFishBiomassG,
    estimatedBioloadGL: calculation?.estimatedBioloadGL,
    temp: readNumber(data.temp),
    level: readNumber(data.level),
    quality: readNumber(data.quality),
    minTemp: readNumber(data.minTemp),
    maxTemp: readNumber(data.maxTemp),
    minPh: readNumber(data.minPh),
    maxPh: readNumber(data.maxPh),
    minLevel: readNumber(data.minLevel),
    minQuality: readNumber(data.minQuality),
    feeder: data.feeder === 'Active' ? 'Active' : 'Inactive',
    light: data.light === 'On' ? 'On' : 'Off',
    filter: data.filter === 'Active' ? 'Active' : 'Inactive',
    automationSettings: mapAutomationSettings(data),
    manualStatus: mapManualStatus(data),
    createdAt: readDate(data.created_at || data.createdAt) || undefined,
    directorySchemaVersion: readNumber(data.directorySchemaVersion),
  };
}

function buildDirectoryDocument(data: Record<string, unknown>, updatedAt: string) {
  const aquarium = mapAquarium('', data);

  return {
    name: aquarium.name,
    ownerId: aquarium.ownerId,
    ownerName: aquarium.ownerName,
    species: aquarium.species,
    ...(aquarium.bioload !== undefined ? { bioload: aquarium.bioload } : {}),
    ...(aquarium.fishCount !== undefined ? { fishCount: aquarium.fishCount } : {}),
    ...(aquarium.tankType !== undefined ? { tankType: aquarium.tankType } : {}),
    ...(aquarium.tankSizeLiters !== undefined
      ? { tankSizeLiters: aquarium.tankSizeLiters }
      : {}),
    ...(aquarium.tankLengthCm !== undefined
      ? { tankLengthCm: aquarium.tankLengthCm }
      : {}),
    ...(aquarium.tankWidthCm !== undefined
      ? { tankWidthCm: aquarium.tankWidthCm }
      : {}),
    ...(aquarium.tankHeightCm !== undefined
      ? { tankHeightCm: aquarium.tankHeightCm }
      : {}),
    ...(aquarium.workingWaterVolumeLiters !== undefined
      ? { workingWaterVolumeLiters: aquarium.workingWaterVolumeLiters }
      : {}),
    ...(aquarium.hasFiltrationSystem !== undefined
      ? { hasFiltrationSystem: aquarium.hasFiltrationSystem }
      : {}),
    ...(aquarium.filtrationSetup !== undefined
      ? { filtrationSetup: aquarium.filtrationSetup }
      : {}),
    ...(aquarium.createdAt ? { createdAt: aquarium.createdAt } : {}),
    updatedAt,
    schemaVersion: DIRECTORY_SCHEMA_VERSION,
  };
}

export async function getCurrentUserProfile(user: User): Promise<UserProfile> {
  const firebase = requireFirebase();
  const snapshot = await getDoc(doc(firebase.db, 'users', user.uid));

  if (!snapshot.exists()) {
    throw new Error('Your SmartAqua Pro user profile was not found.');
  }

  return mapUser(snapshot.id, snapshot.data() as Record<string, unknown>);
}

export async function getEmailVerificationRequired(user: User) {
  const firebase = requireFirebase();
  const snapshot = await getDoc(
    doc(firebase.db, 'authorization_user_policies', user.uid)
  );
  return snapshot.exists() && snapshot.data().emailVerificationRequired === false
    ? false
    : true;
}

export const VERIFICATION_POLICY_UNAVAILABLE_MESSAGE =
  'Your credentials were accepted, but SmartAqua Pro could not load the trusted email-verification policy. Please contact the system administrator.';

export class VerificationPolicyUnavailableError extends Error {
  readonly code = 'verification-policy/unavailable';

  constructor() {
    super(VERIFICATION_POLICY_UNAVAILABLE_MESSAGE);
    this.name = 'VerificationPolicyUnavailableError';
  }
}

export async function hasProtectedEmailAccess(user: User) {
  if (user.emailVerified) return true;

  try {
    return !(await getEmailVerificationRequired(user));
  } catch {
    throw new VerificationPolicyUnavailableError();
  }
}

async function assertProtectedEmailAccess(user: User) {
  if (!(await hasProtectedEmailAccess(user))) {
    throw new Error('Please verify your email before accessing SmartAqua Pro.');
  }
}

export function subscribeToCurrentUserProfile(
  user: User,
  onProfile: (profile: UserProfile | null) => void,
  onRevoked: () => void,
  onError: (error: unknown) => void
) {
  const firebase = requireFirebase();

  return onSnapshot(
    doc(firebase.db, 'users', user.uid),
    (snapshot) => {
      onProfile(
        snapshot.exists()
          ? mapUser(snapshot.id, snapshot.data() as Record<string, unknown>)
          : null
      );
    },
    (error) => {
      if (error.code === 'permission-denied') {
        onRevoked();
        return;
      }

      onError(error);
    }
  );
}

export async function signInUser(email: string, password: string) {
  const firebase = requireFirebase();
  const credential = await signInWithEmailAndPassword(
    firebase.auth,
    email.trim(),
    password
  );

  if (!(await hasProtectedEmailAccess(credential.user))) {
    return null;
  }

  try {
    return await getCurrentUserProfile(credential.user);
  } catch (error) {
    await signOut(firebase.auth);
    throw error;
  }
}

export async function registerUser(name: string, email: string, password: string) {
  const firebase = requireFirebase();
  const credential = await createUserWithEmailAndPassword(
    firebase.auth,
    email.trim(),
    password
  );
  const now = new Date().toISOString();

  try {
    await setDoc(doc(firebase.db, 'users', credential.user.uid), {
      full_name: name.trim(),
      name: name.trim(),
      email: email.trim(),
      contact_number: '',
      role: 'User',
      account_status: 'active',
      created_at: now,
      updated_at: now,
      createdAt: now,
      updatedAt: now,
    });
    await sendEmailVerification(credential.user);
  } catch (error) {
    await deleteUser(credential.user).catch(() => undefined);
    throw error;
  }
}

export async function resendVerificationEmail() {
  const firebase = requireFirebase();
  const currentUser = firebase.auth.currentUser;

  if (!currentUser) {
    throw new Error('Please sign in again before requesting another verification email.');
  }

  if (!currentUser.emailVerified && (await getEmailVerificationRequired(currentUser))) {
    await sendEmailVerification(currentUser);
  }
}

export async function refreshEmailVerification() {
  const firebase = requireFirebase();
  const currentUser = firebase.auth.currentUser;

  if (!currentUser) {
    throw new Error('Your session expired. Please sign in again.');
  }

  await reload(currentUser);
  if (currentUser.emailVerified) {
    await getIdToken(currentUser, true);
  }
  return hasProtectedEmailAccess(currentUser);
}

export async function signOutUser() {
  if (auth) await signOut(auth);
}

export async function getOwnedAquariums(ownerId: string): Promise<Aquarium[]> {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in to access aquarium data.');
  await assertProtectedEmailAccess(current);
  if (current.uid !== ownerId) {
    throw new Error('You can only access aquariums assigned to your account.');
  }

  const snapshot = await getDocs(
    query(collection(firebase.db, 'aquariums'), where('ownerId', '==', ownerId))
  );
  const legacy = snapshot.docs.filter(
    (item) => item.data().directorySchemaVersion !== DIRECTORY_SCHEMA_VERSION
  );

  for (let start = 0; start < legacy.length; start += 200) {
    const batch = writeBatch(firebase.db);
    const updatedAt = new Date().toISOString();

    for (const aquariumDoc of legacy.slice(start, start + 200)) {
      batch.update(aquariumDoc.ref, {
        directorySchemaVersion: DIRECTORY_SCHEMA_VERSION,
        updatedAt,
      });
      batch.set(
        doc(firebase.db, DIRECTORY_COLLECTION, aquariumDoc.id),
        buildDirectoryDocument(aquariumDoc.data(), updatedAt)
      );
    }

    await batch.commit();
  }

  return snapshot.docs.map((item) => mapAquarium(item.id, item.data()));
}

export async function getAdminDirectory() {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in.');
  await assertProtectedEmailAccess(current);

  const profile = await getCurrentUserProfile(current);
  if (profile.role !== 'Admin') throw new Error('Admin access is required.');

  const [usersSnapshot, aquariumsSnapshot] = await Promise.all([
    getDocs(collection(firebase.db, 'users')),
    getDocs(collection(firebase.db, DIRECTORY_COLLECTION)),
  ]);

  return {
    users: usersSnapshot.docs.map((item) => mapUser(item.id, item.data())),
    aquariums: aquariumsSnapshot.docs.map((item) =>
      mapAquarium(item.id, item.data()) as AquariumDirectoryEntry
    ),
  };
}

async function requireAquariumProfileOwner(aquariumId: string) {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in to manage an aquarium.');
  await assertProtectedEmailAccess(current);

  const [profile, snapshot] = await Promise.all([
    getCurrentUserProfile(current),
    getDoc(doc(firebase.db, 'aquariums', aquariumId)),
  ]);
  if (profile.role === 'Admin') {
    throw new Error('Administrators cannot manage user aquarium profiles.');
  }
  if (!snapshot.exists()) throw new Error('Aquarium not found.');

  const data = snapshot.data() as Record<string, unknown>;
  if (readString(data.ownerId) !== current.uid) {
    throw new Error('You can only manage aquariums assigned to your account.');
  }

  return { firebase, profile, snapshot, data };
}

export async function createAquariumProfile(
  data: AquariumProfileWriteData,
  device: { deviceId: string },
) {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in to add an aquarium.');
  await assertProtectedEmailAccess(current);

  const profile = await getCurrentUserProfile(current);
  if (profile.role === 'Admin') {
    throw new Error('Administrators cannot create user aquarium profiles.');
  }

  const error = validateDeviceId(device.deviceId);
  if (error) throw new Error(error);
  const base = process.env.EXPO_PUBLIC_SMARTAQUA_API_URL;
  if (!base) throw new Error('Device setup server is not configured. Contact the app provider.');
  const url = new URL('/api/devices/claim', base);
  if (url.protocol !== 'https:' && !(__DEV__ && url.protocol === 'http:')) {
    throw new Error('The device setup server must use HTTPS.');
  }
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await current.getIdToken()}` },
      body: JSON.stringify({ deviceId: normalizeDeviceId(device.deviceId), profile: data }),
    });
  } catch {
    throw new Error('Connection interrupted. Retry with the same account and device ID to resume setup.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : 'Device setup is unavailable.');
  if (result?.status !== 'claimed' || typeof result.aquariumId !== 'string' ||
    result.deviceId !== normalizeDeviceId(device.deviceId)) throw new Error('Unexpected device setup response.');
  return result.aquariumId as string;
}

export async function updateAquariumProfile(
  aquariumId: string,
  updates: AquariumProfileWriteData
) {
  const { firebase, snapshot, data } = await requireAquariumProfileOwner(aquariumId);
  const updatedAt = new Date().toISOString();
  const nextData = {
    ...data,
    ...updates,
    updatedAt,
    directorySchemaVersion: DIRECTORY_SCHEMA_VERSION,
  };
  const batch = writeBatch(firebase.db);
  batch.update(snapshot.ref, {
    ...updates,
    updatedAt,
    directorySchemaVersion: DIRECTORY_SCHEMA_VERSION,
  });
  batch.set(
    doc(firebase.db, DIRECTORY_COLLECTION, aquariumId),
    buildDirectoryDocument(nextData, updatedAt)
  );
  await batch.commit();
  if (data.deviceId === 'SAQ-7K3M-9R2X') {
    try { await syncWaterLevelProfile(aquariumId); }
    catch { throw new Error('Aquarium profile saved, but water-level device synchronization failed. Reopen and save the profile to retry.'); }
  }
  return mapAquarium(aquariumId, nextData);
}

export async function prepareAquariumDeletion(aquariumId: string) {
  await requireAquariumProfileOwner(aquariumId);
  if (!functions) throw new Error('The trusted Firebase service is unavailable.');

  const idempotencyKey = `aquarium-deletion-${aquariumId}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
  const callable = httpsCallable<
    { aquariumId: string; idempotencyKey: string },
    unknown
  >(functions, 'prepareAquariumDeletion');
  const response = await callable({ aquariumId, idempotencyKey });
  const result = response.data;

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error('The trusted deletion service returned an invalid response.');
  }
  const record = result as Record<string, unknown>;
  if (
    typeof record.operationId !== 'string' ||
    record.resourceId !== aquariumId ||
    record.status !== 'prepared'
  ) {
    throw new Error('The trusted deletion service did not confirm preparation.');
  }

  return {
    operationId: record.operationId,
    resourceId: aquariumId,
    status: 'prepared' as const,
  };
}

async function requireOwnedAquariumForControl(aquariumId: string) {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in to control an aquarium.');
  await assertProtectedEmailAccess(current);

  const [profile, snapshot] = await Promise.all([
    getCurrentUserProfile(current),
    getDoc(doc(firebase.db, 'aquariums', aquariumId)),
  ]);

  if (profile.role === 'Admin') {
    throw new Error('Administrators cannot control user aquariums.');
  }
  if (!snapshot.exists()) throw new Error('Aquarium not found.');

  const data = snapshot.data() as Record<string, unknown>;
  if (readString(data.ownerId) !== current.uid) {
    throw new Error('You are not authorized to control this aquarium.');
  }

  return { firebase, profile, snapshot, data };
}

async function commitAquariumControlUpdate(
  aquariumId: string,
  updates: Record<string, unknown>
) {
  const { firebase, snapshot, data } = await requireOwnedAquariumForControl(aquariumId);
  const updatedAt = new Date().toISOString();
  const nextData = {
    ...data,
    ...updates,
    updatedAt,
    directorySchemaVersion: DIRECTORY_SCHEMA_VERSION,
  };
  const batch = writeBatch(firebase.db);

  batch.update(snapshot.ref, {
    ...updates,
    updatedAt,
    directorySchemaVersion: DIRECTORY_SCHEMA_VERSION,
  });
  batch.set(
    doc(firebase.db, DIRECTORY_COLLECTION, aquariumId),
    buildDirectoryDocument(nextData, updatedAt)
  );
  await batch.commit();

  return mapAquarium(aquariumId, nextData);
}

export async function saveAutomationSettings(
  aquariumId: string,
  settings: AutomationSettings
) {
  return commitAquariumControlUpdate(aquariumId, { automationSettings: settings });
}

export async function saveManualSystemStatus(
  aquariumId: string,
  status: ManualSystemStatus
) {
  return commitAquariumControlUpdate(aquariumId, { manualStatus: status });
}

export async function syncDeviceControlProfile(
  aquariumId: string,
  profile: DeviceControlProfile
) {
  if (!rtdb) throw new Error('Realtime Database is unavailable.');
  const { data } = await requireOwnedAquariumForControl(aquariumId);
  await set(ref(rtdb, `devices/${aquariumId}/control`), {
    ...profile, waterLevelProfile: getWaterLevelControl(data as LevelProfileInput),
  });
}

async function syncWaterLevelProfile(aquariumId: string) {
  if (!rtdb) return;
  const { data } = await requireOwnedAquariumForControl(aquariumId);
  if (data.deviceId !== 'SAQ-7K3M-9R2X') return;
  const control = ref(rtdb, `devices/${aquariumId}/control`);
  if (!(await get(control)).exists()) return;
  await update(control, { waterLevelProfile: getWaterLevelControl(data as LevelProfileInput) });
}

export async function publishDeviceCommand(options: {
  aquariumId: string;
  type: DeviceCommandType;
  state?: ManualSystemStatus[Exclude<SystemField, 'feeder'>];
  durationMs?: number;
}) {
  if (!rtdb || !auth) throw new Error('Realtime Database is unavailable.');
  const { profile } = await requireOwnedAquariumForControl(options.aquariumId);
  const requestedAt = Date.now();
  const payload = Object.fromEntries(
    Object.entries({
      aquariumId: options.aquariumId,
      commandId: `${options.type}-${requestedAt}`,
      type: options.type,
      requestedAt,
      requestedBy: profile.id,
      state: options.state,
      durationMs: options.durationMs,
    }).filter(([, value]) => value !== undefined)
  );

  await set(ref(rtdb, `devices/${options.aquariumId}/commands/latest`), payload);
}

export function subscribeToControlProfile(
  aquariumId: string,
  onData: (profile: DeviceControlProfile | null) => void,
  onError: (message: string) => void
) {
  if (!rtdb) {
    onError('Realtime Database is unavailable.');
    return () => undefined;
  }

  let cancelled = false;
  let unsubscribe: (() => void) | undefined;

  void requireOwnedAquariumForControl(aquariumId)
    .then(() => {
      if (cancelled || !rtdb) return;
      unsubscribe = onValue(
        ref(rtdb, `devices/${aquariumId}/control`),
        (snapshot) => {
          const value = snapshot.val();
          if (!value || typeof value !== 'object' || Array.isArray(value)) {
            onData(null);
            return;
          }

          const data = value as Record<string, unknown>;
          const mode = data.mode === 'automation' ? 'automation' : 'manual';
          onData({
            mode,
            automationEnabled: readBoolean(data.automationEnabled, false),
            feedingTimes: readStringArray(data.feedingTimes, []),
            lightOnTime: readString(data.lightOnTime) || undefined,
            lightOffTime: readString(data.lightOffTime) || undefined,
            filtrationStartTime: readString(data.filtrationStartTime),
            filtrationRuntimeHours: readNumber(data.filtrationRuntimeHours) ?? 0,
            manualLightState: data.manualLightState === 'On' ? 'On' : 'Off',
            manualFilterState:
              data.manualFilterState === 'Active' ? 'Active' : 'Inactive',
            updatedAt: readNumber(data.updatedAt) ?? 0,
          });
        },
        () => onError('Device control state is unavailable for this aquarium.')
      );
    })
    .catch((error) => {
      if (!cancelled) onError(getFirebaseErrorMessage(error, 'Device controls are unavailable.'));
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}



export function subscribeToAquariumTelemetry(
  aquariumId: string,
  onData: (telemetry: DeviceTelemetry | null) => void,
  onError: (message: string) => void
) {
  if (!rtdb || !db || !auth) {
    onError(firebaseConfigurationError || 'Realtime Database is unavailable.');
    return () => undefined;
  }

  let cancelled = false;
  let unsubscribe: (() => void) | undefined;

  void (async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('You must be logged in to view device data.');
    await assertProtectedEmailAccess(current);

    const [profile, aquariumSnapshot] = await Promise.all([
      getCurrentUserProfile(current),
      getDoc(doc(db, 'aquariums', aquariumId)),
    ]);
    const aquariumOwnerId = aquariumSnapshot.exists()
      ? readString(aquariumSnapshot.data().ownerId)
      : '';

    if (profile.role === 'Admin' || aquariumOwnerId !== profile.id) {
      throw new Error('You are not authorized to view this aquarium device.');
    }
    if (cancelled) return;

    unsubscribe = onValue(
      ref(rtdb, `devices/${aquariumId}/telemetry`),
      (snapshot) => onData(mapTelemetry(snapshot.val())),
      () => onError('Live device data is unavailable for this aquarium.')
    );
  })().catch((error) => {
    if (!cancelled) {
      onError(getFirebaseErrorMessage(error, 'Live device data is unavailable.'));
    }
  });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

export function getFirebaseErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object') return fallback;
  const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
  const known: Record<string, string> = {
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/email-already-in-use': 'An account already uses this email address.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/weak-password': 'Use a stronger password with at least six characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait before trying again.',
  };
  if (known[code]) return known[code];
  return error instanceof Error && error.message ? error.message : fallback;
}
