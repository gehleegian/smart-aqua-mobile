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
import { onValue, ref, set, get, update, runTransaction } from 'firebase/database';
import { mailboxCommandId, publishConfirmedCommand, type MailboxCommand } from '../utils/commandMailbox';
import { readServerClockOffset } from '../utils/firebaseServerClock';
import { getWaterLevelControl, usesProfileWaterLevel, type LevelProfileInput } from '../utils/waterLevelProfile.ts';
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
  type QueryConstraint,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { mapTelemetry } from '@/utils/device-telemetry-parser';
import { setDeviceTelemetryClockOffsetMs } from '@/utils/device-telemetry';
import { getActiveMembership } from '@/services/org-context';

import { auth, db, firebaseConfigurationError, functions, rtdb } from '@/firebase';
import type {
  Aquarium,
  AquariumDirectoryEntry,
  AquariumProfileWriteData,
  AutomationSettings,
  DeviceCommand,
  DeviceCommandAck,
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
    orgId: readString(data.orgId) || undefined,
    caretakerIds: Array.isArray(data.caretakerIds)
      ? data.caretakerIds.filter((item): item is string => typeof item === 'string')
      : [],
    status: data.status === 'setup' ? 'setup' : 'active',
    deviceId: readString(data.deviceId) || undefined,
    speciesId: readString(data.speciesId) || undefined,
    filterCapacity: readString(data.filterCapacity) || undefined,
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
    minTdsPpm: readNumber(data.minTdsPpm),
    maxTdsPpm: readNumber(data.maxTdsPpm),
    ...(data.thresholdOverrides && typeof data.thresholdOverrides === 'object' && !Array.isArray(data.thresholdOverrides)
      ? { thresholdOverrides: data.thresholdOverrides as Aquarium['thresholdOverrides'] } : {}),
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

/**
 * The tanks of the active organization (docs/access-model.md): an owner sees
 * every tank of the org, a caretaker only the tanks assigned to them. The
 * Firestore rules require exactly these query shapes. Pre-org tanks (no orgId)
 * are still listed by ownerId for their owner.
 */
export function subscribeToOrgAquariums(
  options: { uid: string; orgId: string | null; role: 'owner' | 'caretaker' | null },
  onData: (aquariums: Aquarium[]) => void,
  onError: (message: string) => void
) {
  if (!db) {
    onError(firebaseConfigurationError || 'Firebase is unavailable.');
    return () => undefined;
  }
  const constraints: QueryConstraint[] = options.orgId
    ? options.role === 'caretaker'
      ? [where('orgId', '==', options.orgId), where('caretakerIds', 'array-contains', options.uid)]
      : [where('orgId', '==', options.orgId)]
    : [where('ownerId', '==', options.uid)];
  return onSnapshot(
    query(collection(db, 'aquariums'), ...constraints),
    (snapshot) => {
      const aquariums = snapshot.docs
        .map((item) => mapAquarium(item.id, item.data()))
        // Without an org, only legacy (org-less) tanks belong in the ownerId list.
        .filter((aquarium) => (options.orgId ? true : !aquarium.orgId))
        .sort((left, right) => left.name.localeCompare(right.name));
      onData(aquariums);
    },
    (error) => onError(getFirebaseErrorMessage(error, 'Unable to load your aquariums.'))
  );
}

export async function getAquarium(aquariumId: string) {
  const firebase = requireFirebase();
  const snapshot = await getDoc(doc(firebase.db, 'aquariums', aquariumId));
  return snapshot.exists() ? mapAquarium(snapshot.id, snapshot.data()) : null;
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

type AquariumAction = 'view' | 'command' | 'update';

/**
 * Same decision as the web's requireAquariumAccess / assertRealtimeDeviceAccess:
 * owners of the tank's (active) org manage it; assigned caretakers may view it
 * and send device commands. Pre-org tanks belong to ownerId. The Firestore and
 * RTDB rules enforce the same model; this only gives a clear message early.
 */
async function requireAquariumAccess(aquariumId: string, action: AquariumAction) {
  const firebase = requireFirebase();
  const current = firebase.auth.currentUser;
  if (!current) throw new Error('You must be logged in to access this aquarium.');
  await assertProtectedEmailAccess(current);

  const [profile, snapshot] = await Promise.all([
    getCurrentUserProfile(current),
    getDoc(doc(firebase.db, 'aquariums', aquariumId)),
  ]);
  if (profile.role === 'Admin') {
    throw new Error('Administrators cannot manage or control user aquariums.');
  }
  if (!snapshot.exists()) throw new Error('Aquarium not found.');

  const data = snapshot.data() as Record<string, unknown>;
  const orgId = readString(data.orgId);
  const membership = getActiveMembership();
  const inActiveOrg = Boolean(orgId) && membership?.orgId === orgId && membership.org.status === 'active';
  const isOwner = orgId ? inActiveOrg && membership?.role === 'owner' : readString(data.ownerId) === current.uid;
  const caretakerIds = Array.isArray(data.caretakerIds) ? data.caretakerIds : [];
  const isAssignedCaretaker = inActiveOrg && membership?.role === 'caretaker' && caretakerIds.includes(current.uid);

  if (!isOwner && !(action !== 'update' && isAssignedCaretaker)) {
    throw new Error(
      action === 'update'
        ? 'Only an owner of this organization can change this aquarium.'
        : 'You are not assigned to this aquarium.'
    );
  }

  return { firebase, profile, snapshot, data, isOwner };
}

/** Setup wizard (owner only): the fields the web's SetupWizard writes, then status 'active'. */
export type AquariumSetupData = {
  name: string;
  species: ['Goldfish'];
  tankLengthCm: number;
  tankWidthCm: number;
  tankHeightCm: number;
  tankSizeLiters: number;
  workingWaterVolumeLiters: number;
  hasFiltrationSystem: boolean;
  filtrationSetup?: string;
  filterCapacity?: string;
  fishCount: number;
  fishWeightsG: number[];
  status: 'active';
};

export async function saveAquariumSetup(aquariumId: string, setup: AquariumSetupData) {
  return updateAquariumProfile(aquariumId, setup);
}

export async function updateAquariumProfile(
  aquariumId: string,
  updates: AquariumProfileWriteData | AquariumSetupData
) {
  const { firebase, snapshot, data } = await requireAquariumAccess(aquariumId, 'update');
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
    // The rules require the editor's uid; it feeds the settings-change log.
    updatedBy: firebase.auth.currentUser?.uid,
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
  await requireAquariumAccess(aquariumId, 'update');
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

async function commitAquariumControlUpdate(
  aquariumId: string,
  updates: Record<string, unknown>
) {
  const { firebase, snapshot, data } = await requireAquariumAccess(aquariumId, 'update');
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
    // The rules require the editor's uid; it feeds the settings-change log.
    updatedBy: firebase.auth.currentUser?.uid,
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
  // A caretaker's device command is the record; manualStatus is owner-written (web parity).
  if (getActiveMembership()?.role === 'caretaker') return null;
  return commitAquariumControlUpdate(aquariumId, { manualStatus: status });
}

export async function syncDeviceControlProfile(
  aquariumId: string,
  profile: DeviceControlProfile
) {
  if (!rtdb) throw new Error('Realtime Database is unavailable.');
  // Caretakers send commands only; the control profile is owner-written (RTDB rules).
  if (getActiveMembership()?.role === 'caretaker') return;
  const { data } = await requireAquariumAccess(aquariumId, 'update');
  await set(ref(rtdb, `devices/${aquariumId}/control`), {
    ...profile, waterLevelProfile: getWaterLevelControl(data as LevelProfileInput),
  });
}

async function syncWaterLevelProfile(aquariumId: string) {
  if (!rtdb) return;
  const { data } = await requireAquariumAccess(aquariumId, 'update');
  if (!usesProfileWaterLevel(data as LevelProfileInput)) return;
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
  const { profile } = await requireAquariumAccess(options.aquariumId, 'command');
  const deviceDatabase = rtdb;
  const devicePath = `devices/${options.aquariumId}`;
  const clockOffset = await readServerClockOffset(deviceDatabase);
  const requestedAt = Math.round(Date.now() + clockOffset);
  const payload = Object.fromEntries(
    Object.entries({
      aquariumId: options.aquariumId,
      commandId: `${options.type}-${requestedAt}-${Math.random().toString(36).slice(2, 10)}`,
      type: options.type,
      requestedAt,
      requestedBy: profile.id,
      state: options.state,
      durationMs: options.durationMs,
    }).filter(([, value]) => value !== undefined)
  );

  const latest = ref(deviceDatabase, `${devicePath}/commands/latest`);
  await publishConfirmedCommand(payload as MailboxCommand, {
    readLatest: async () => (await get(latest)).val(),
    readAck: async () => (await get(ref(deviceDatabase, `${devicePath}/commandAck/latest`)).catch(() => null))?.val() ?? null,
    readTelemetry: async () => (await get(ref(deviceDatabase, `${devicePath}/telemetry`))).val(),
    claim: async (expectedId, next) => (await runTransaction(latest,
      current => mailboxCommandId(current) === expectedId ? next : undefined,
      { applyLocally: false })).committed,
    now: () => Date.now() + clockOffset,
    pause: () => new Promise(resolve => setTimeout(resolve, 500)),
  });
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

  void requireAquariumAccess(aquariumId, 'view')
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



// New firmware stamps telemetry with the RTDB server time. Phone clocks drift,
// so freshness is judged on server time (same as the web's deviceService).
let serverTimeOffsetUnsubscribe: (() => void) | null = null;
let serverTimeOffsetSubscribers = 0;

function retainServerTimeOffset() {
  if (!rtdb) return () => undefined;
  serverTimeOffsetSubscribers += 1;
  if (!serverTimeOffsetUnsubscribe) {
    serverTimeOffsetUnsubscribe = onValue(
      ref(rtdb, '.info/serverTimeOffset'),
      (snapshot) => setDeviceTelemetryClockOffsetMs(Number(snapshot.val() || 0)),
      () => setDeviceTelemetryClockOffsetMs(0)
    );
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    serverTimeOffsetSubscribers = Math.max(0, serverTimeOffsetSubscribers - 1);
    if (serverTimeOffsetSubscribers === 0 && serverTimeOffsetUnsubscribe) {
      serverTimeOffsetUnsubscribe();
      serverTimeOffsetUnsubscribe = null;
    }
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
  const releaseOffset = retainServerTimeOffset();

  void (async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('You must be logged in to view device data.');
    await assertProtectedEmailAccess(current);

    await requireAquariumAccess(aquariumId, 'view');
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
    releaseOffset();
  };
}

/** commands/latest and commandAck/latest, for the pending → done / failed / no response status. */
export function subscribeToCommandState(
  aquariumId: string,
  onData: (state: { command: DeviceCommand | null; ack: DeviceCommandAck | null }) => void
) {
  if (!rtdb) return () => undefined;
  let command: DeviceCommand | null = null;
  let ack: DeviceCommandAck | null = null;
  const emit = () => onData({ command, ack });
  const record = (value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  const offCommand = onValue(ref(rtdb, `devices/${aquariumId}/commands/latest`), (snapshot) => {
    const data = record(snapshot.val());
    command = data && typeof data.commandId === 'string' && typeof data.requestedAt === 'number'
      ? (data as unknown as DeviceCommand)
      : null;
    emit();
  }, () => undefined);
  const offAck = onValue(ref(rtdb, `devices/${aquariumId}/commandAck/latest`), (snapshot) => {
    const data = record(snapshot.val());
    ack = data && typeof data.commandId === 'string' && (data.status === 'done' || data.status === 'failed')
      ? (data as unknown as DeviceCommandAck)
      : null;
    emit();
  }, () => undefined);
  return () => {
    offCommand();
    offAck();
  };
}

export function getFirebaseErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object') return fallback;
  const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
  const known: Record<string, string> = {
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/email-already-in-use': 'An account already uses this email address.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/weak-password': 'Use a stronger password: at least 8 characters, with a letter and a number.',
    'auth/user-disabled': 'Your temporary password expired. Ask your owner to resend it.',
    'auth/too-many-requests': 'Too many attempts. Please wait before trying again.',
  };
  if (known[code]) return known[code];
  return error instanceof Error && error.message ? error.message : fallback;
}
