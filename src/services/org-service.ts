// Mobile port of the web app's src/services/orgService.ts (Sprint 3/4 access
// model, docs/access-model.md in the web repo). Reads go straight to Firestore
// under the org-scoped rules; every write is a callable.
import { collection, collectionGroup, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { db, functions } from '@/firebase';
import { setMemberships, type Membership, type OrgRole, type OrgSummary } from './org-context';

export interface TeamMember {
  uid: string;
  role: OrgRole;
  email: string | null;
  displayName: string;
  joinedAt: number;
  aquariumIds: string[];
}

export interface PendingInvite {
  id: string;
  email: string;
  aquariumIds: string[];
  expiresAt: number;
  createdAt: number;
}

export interface OrgAquariumOption {
  id: string;
  name: string;
  status: string;
  caretakerIds: string[];
}

function requireDb() {
  if (!db) throw new Error('Firebase is not configured.');
  return db;
}

function readOrg(id: string, data: Record<string, unknown> | undefined): OrgSummary {
  return {
    id,
    name: typeof data?.name === 'string' ? data.name : 'Organization',
    type: data?.type === 'business' ? 'business' : 'personal',
    status: data?.status === 'suspended' ? 'suspended' : 'active',
  };
}

export async function loadMemberships(uid: string): Promise<Membership[]> {
  const firestore = requireDb();
  const snapshot = await getDocs(query(collectionGroup(firestore, 'members'), where('uid', '==', uid)));
  const memberships = await Promise.all(
    snapshot.docs.map(async (member) => {
      const orgId = member.ref.parent.parent?.id ?? '';
      const role = member.get('role');
      if (!orgId || (role !== 'owner' && role !== 'caretaker')) return null;
      const org = await getDoc(doc(firestore, 'organizations', orgId));
      return {
        orgId,
        role,
        joinedAt: Number(member.get('joinedAt') ?? 0),
        org: readOrg(orgId, org.data()),
      } satisfies Membership;
    })
  );
  return memberships
    .filter((item): item is Membership => item !== null)
    .sort((left, right) => (left.role === right.role ? left.joinedAt - right.joinedAt : left.role === 'owner' ? -1 : 1));
}

export async function listOrgAquariums(orgId: string): Promise<OrgAquariumOption[]> {
  const snapshot = await getDocs(query(collection(requireDb(), 'aquariums'), where('orgId', '==', orgId)));
  return snapshot.docs
    .map((entry) => ({
      id: entry.id,
      name: typeof entry.get('name') === 'string' ? entry.get('name') : 'Unnamed aquarium',
      status: typeof entry.get('status') === 'string' ? entry.get('status') : 'active',
      caretakerIds: Array.isArray(entry.get('caretakerIds')) ? entry.get('caretakerIds') : [],
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

export async function listTeam(orgId: string, aquariums: OrgAquariumOption[]): Promise<TeamMember[]> {
  const snapshot = await getDocs(collection(requireDb(), 'organizations', orgId, 'members'));
  return snapshot.docs
    .map((entry) => ({
      uid: entry.id,
      role: entry.get('role') === 'owner' ? 'owner' : 'caretaker',
      email: typeof entry.get('email') === 'string' ? entry.get('email') : null,
      displayName: typeof entry.get('displayName') === 'string' ? entry.get('displayName') : entry.id,
      joinedAt: Number(entry.get('joinedAt') ?? 0),
      aquariumIds: aquariums.filter((aquarium) => aquarium.caretakerIds.includes(entry.id)).map((aquarium) => aquarium.id),
    }) satisfies TeamMember)
    .sort((left, right) => (left.role === right.role ? left.displayName.localeCompare(right.displayName) : left.role === 'owner' ? -1 : 1));
}

export async function listPendingInvites(orgId: string): Promise<PendingInvite[]> {
  const snapshot = await getDocs(query(collection(requireDb(), 'invites'), where('orgId', '==', orgId)));
  const now = Date.now();
  return snapshot.docs
    .filter((entry) => !entry.get('usedAt') && !entry.get('revokedAt') && Number(entry.get('expiresAt')) > now)
    .map((entry) => ({
      id: entry.id,
      email: String(entry.get('email') ?? ''),
      aquariumIds: Array.isArray(entry.get('aquariumIds')) ? entry.get('aquariumIds') : [],
      expiresAt: Number(entry.get('expiresAt')),
      createdAt: Number(entry.get('createdAt') ?? 0),
    }))
    .sort((left, right) => right.createdAt - left.createdAt);
}

/** Owners left after removing or demoting `uid`; the UI blocks the action at 0 (the server enforces it too). */
export function ownersRemainingWithout(members: Pick<TeamMember, 'uid' | 'role'>[], uid: string) {
  return members.filter((member) => member.role === 'owner' && member.uid !== uid).length;
}

// ---- Callables (web repo functions/src/orgAccess.ts) --------------------------

export async function callFunction<T>(name: string, data: Record<string, unknown>, timeout?: number): Promise<T> {
  if (!functions) throw new Error('Firebase is not configured.');
  try {
    const result = await httpsCallable<Record<string, unknown>, T>(functions, name, timeout ? { timeout } : undefined)(data);
    return result.data;
  } catch (error) {
    // HttpsError messages are written for people ("Invalid code.").
    const message = error instanceof Error ? error.message : '';
    throw new Error(message && message !== 'internal' ? message : 'Something went wrong. Try again.');
  }
}

export type ClaimResult = { orgId: string; aquariumId: string; deviceId: string; orgCreated: boolean };

export function createInvite(input: { orgId: string; email: string; aquariumIds: string[] }) {
  return callFunction<{ inviteId: string; token: string; path: string; expiresAt: number }>('createInvite', input);
}

export function acceptInvite(token: string) {
  return callFunction<{ orgId: string; aquariumIds: string[] }>('acceptInvite', { token });
}

export function revokeInvite(inviteId: string) {
  return callFunction<{ inviteId: string }>('revokeInvite', { inviteId });
}

export function removeMember(orgId: string, uid: string) {
  return callFunction<{ removed: boolean }>('removeMember', { orgId, uid });
}

/** Co-owners: promote a caretaker to owner or demote an owner (at least one owner always). */
export function setMemberRole(orgId: string, uid: string, role: OrgRole) {
  return callFunction<{ changed: boolean; primaryOwnerMoved: string[] }>('setMemberRole', { orgId, uid, role });
}

export function updateCaretakerAssignments(orgId: string, uid: string, aquariumIds: string[]) {
  return callFunction<{ changed: string[] }>('updateCaretakerAssignments', { orgId, uid, aquariumIds });
}

/** Loads the user's memberships into the org store (after sign-in, a claim or an accepted invite). */
export async function refreshOrgContext(uid: string) {
  await setMemberships(uid, await loadMemberships(uid));
}
