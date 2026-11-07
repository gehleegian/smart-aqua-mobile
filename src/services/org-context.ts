// Mobile port of the web app's src/services/orgContext.ts: a small non-React
// store for the signed-in user's organizations and the active one. Services
// read it to scope queries and to skip owner-only writes for caretakers; the
// UI reads it through useOrg(). Firestore and RTDB rules enforce the same
// model; this only shapes the UI. AsyncStorage replaces localStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type OrgRole = 'owner' | 'caretaker';
export type OrgStatus = 'active' | 'suspended';

export interface OrgSummary {
  id: string;
  name: string;
  type: 'personal' | 'business';
  status: OrgStatus;
}

export interface Membership {
  orgId: string;
  role: OrgRole;
  joinedAt: number;
  org: OrgSummary;
}

type Listener = () => void;

const ACTIVE_ORG_KEY = 'smartAquaActiveOrg';
let memberships: Membership[] = [];
let activeOrgId: string | null = null;
let currentUid: string | null = null;
let loaded = false;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export async function setMemberships(uid: string | null, next: Membership[]) {
  currentUid = uid;
  memberships = next;
  const stored = activeOrgId ?? (await AsyncStorage.getItem(ACTIVE_ORG_KEY).catch(() => null));
  activeOrgId = next.some((item) => item.orgId === stored) ? stored : next[0]?.orgId ?? null;
  loaded = uid !== null;
  if (activeOrgId) await AsyncStorage.setItem(ACTIVE_ORG_KEY, activeOrgId).catch(() => undefined);
  emit();
}

export function setActiveOrg(orgId: string) {
  if (!memberships.some((item) => item.orgId === orgId)) return;
  activeOrgId = orgId;
  void AsyncStorage.setItem(ACTIVE_ORG_KEY, orgId).catch(() => undefined);
  emit();
}

export function clearOrgContext() {
  currentUid = null;
  memberships = [];
  activeOrgId = null;
  loaded = false;
  void AsyncStorage.removeItem(ACTIVE_ORG_KEY).catch(() => undefined);
  emit();
}

export function getMemberships() {
  return memberships;
}

export function getActiveMembership(): Membership | null {
  return memberships.find((item) => item.orgId === activeOrgId) ?? null;
}

export function getCurrentUid() {
  return currentUid;
}

export function isActiveOrgOwner() {
  return getActiveMembership()?.role === 'owner';
}

export function subscribeOrgContext(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type OrgSnapshot = { memberships: Membership[]; active: Membership | null; loaded: boolean };
let cached: OrgSnapshot = { memberships: [], active: null, loaded: false };
function snapshot(): OrgSnapshot {
  const active = getActiveMembership();
  if (memberships !== cached.memberships || active !== cached.active || loaded !== cached.loaded) {
    cached = { memberships, active, loaded };
  }
  return cached;
}

/** The signed-in user's organizations, the active one, and its role. */
export function useOrg() {
  const value = useSyncExternalStore(subscribeOrgContext, snapshot, snapshot);
  return {
    memberships: value.memberships,
    active: value.active,
    loaded: value.loaded,
    role: value.active?.role ?? null,
    isOwner: value.active?.role === 'owner',
    isCaretaker: value.active?.role === 'caretaker',
    switchOrg: setActiveOrg,
  };
}

// ---- Pending invite token: survives sign-up, email verification and an app restart.
const INVITE_KEY = 'smartAquaPendingInvite';
const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export async function savePendingInvite(token: string) {
  await AsyncStorage.setItem(INVITE_KEY, JSON.stringify({ token, savedAt: Date.now() })).catch(() => undefined);
}

export async function readPendingInvite(now = Date.now()): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(INVITE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; savedAt?: unknown };
    if (typeof parsed.token !== 'string' || typeof parsed.savedAt !== 'number' || now - parsed.savedAt > INVITE_TTL_MS) {
      await AsyncStorage.removeItem(INVITE_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export async function clearPendingInvite() {
  await AsyncStorage.removeItem(INVITE_KEY).catch(() => undefined);
}
