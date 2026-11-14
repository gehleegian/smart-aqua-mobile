import { act, useEffect } from 'react';
import { create } from 'react-test-renderer';
import { useMobileData } from '@/hooks/use-mobile-data';
import type { Aquarium } from '@/types/domain';

const mockProfile = { id: 'user', role: 'User' };
const mockUser = { uid: 'user' };
let mockOrg = { active: { orgId: 'org-a' }, role: 'caretaker', loaded: true };
const mockSubscriptions: { next: (tanks: Aquarium[]) => void; stop: jest.Mock }[] = [];
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ profile: mockProfile, user: mockUser }) }));
jest.mock('@/services/org-context', () => ({ useOrg: () => mockOrg }));
jest.mock('@/services/firebase-service', () => ({
  getAdminDirectory: jest.fn(), getFirebaseErrorMessage: (error: Error) => error.message,
  subscribeToAquariumTelemetry: () => jest.fn(),
  subscribeToOrgAquariums: (_scope: unknown, next: (tanks: Aquarium[]) => void) => { const stop = jest.fn(); mockSubscriptions.push({ next, stop }); return stop; },
}));
let result: ReturnType<typeof useMobileData>;
function Probe() {
  const data = useMobileData(false);
  useEffect(() => { result = data; }, [data]);
  return null;
}
it('hides old organization tanks immediately, stops old listeners and ignores late callbacks', async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let tree: ReturnType<typeof create>;
  await act(async () => { tree = create(<Probe />); });
  await act(async () => mockSubscriptions[0].next([{ id: 'tank-a' } as Aquarium]));
  expect(result.aquariums[0].id).toBe('tank-a');
  mockOrg = { ...mockOrg, active: { orgId: 'org-b' } };
  await act(async () => tree.update(<Probe />));
  expect(result.aquariums).toEqual([]); expect(result.loading).toBe(true);
  expect(mockSubscriptions[0].stop).toHaveBeenCalled();
  await act(async () => mockSubscriptions[0].next([{ id: 'late-old-tank' } as Aquarium]));
  expect(result.aquariums).toEqual([]);
  await act(async () => mockSubscriptions[1].next([{ id: 'tank-b' } as Aquarium]));
  expect(result.aquariums[0].id).toBe('tank-b'); expect(result.loading).toBe(false);
  await act(async () => tree.unmount());
  expect(mockSubscriptions[1].stop).toHaveBeenCalled();
});
