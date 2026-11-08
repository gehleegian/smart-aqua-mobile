import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearPendingInvite,
  getActiveMembership,
  readPendingInvite,
  savePendingInvite,
  setActiveOrg,
  setMemberships,
  type Membership,
} from '@/services/org-context';
import { ownersRemainingWithout } from '@/services/org-service';

const member = (orgId: string, role: 'owner' | 'caretaker'): Membership => ({
  orgId, role, joinedAt: 1, org: { id: orgId, name: orgId, type: 'business', status: 'active' },
});

describe('org context', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await setMemberships(null, []);
  });

  it('picks the first membership, keeps a valid switch, and ignores unknown orgs', async () => {
    await setMemberships('u1', [member('shop', 'owner'), member('friend', 'caretaker')]);
    expect(getActiveMembership()?.orgId).toBe('shop');
    setActiveOrg('friend');
    expect(getActiveMembership()?.role).toBe('caretaker');
    setActiveOrg('not-mine');
    expect(getActiveMembership()?.orgId).toBe('friend');
  });

  it('keeps the pending invite through sign-up, and drops it after 48 hours', async () => {
    await savePendingInvite('token-abc');
    expect(await readPendingInvite()).toBe('token-abc');
    expect(await readPendingInvite(Date.now() + 49 * 3_600_000)).toBeNull();
    await savePendingInvite('token-abc');
    await clearPendingInvite();
    expect(await readPendingInvite()).toBeNull();
  });
});

describe('last-owner guard', () => {
  const team = [{ uid: 'a', role: 'owner' as const }, { uid: 'b', role: 'caretaker' as const }];
  it('blocks removing or demoting the only owner', () => {
    expect(ownersRemainingWithout(team, 'a')).toBe(0);
    expect(ownersRemainingWithout([...team, { uid: 'c', role: 'owner' }], 'a')).toBe(1);
    expect(ownersRemainingWithout(team, 'b')).toBe(1);
  });
});
