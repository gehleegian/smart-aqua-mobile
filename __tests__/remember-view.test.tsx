import { act } from 'react';
import { create } from 'react-test-renderer';
import { RememberView } from '@/components/remember-view';

let mockPath = '/dashboard';
const mockRouter = { replace: jest.fn() };
const mockRead = jest.fn();
const mockSave = jest.fn();
const mockPending = jest.fn();
const mockUser = { uid: 'user' };
const mockProfile = { role: 'User' };
const mockOrg = { active: { orgId: 'org' }, role: 'caretaker', loaded: true };
jest.mock('expo-router', () => ({ usePathname: () => mockPath, useRouter: () => mockRouter }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ user: mockUser, profile: mockProfile, emailAccessAllowed: true }) }));
jest.mock('@/services/org-context', () => ({ useOrg: () => mockOrg, readPendingInvite: () => mockPending() }));
jest.mock('@/services/last-view', () => ({ readView: (...args: unknown[]) => mockRead(...args), saveView: (...args: unknown[]) => mockSave(...args) }));
let tree: ReturnType<typeof create>;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks(); mockPath = '/dashboard'; mockRead.mockResolvedValue('/tank/assigned/reports'); mockPending.mockResolvedValue(null);
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); });
it('restores a scoped last view without saving the default dashboard over it', async () => {
  await act(async () => { tree = create(<RememberView />); });
  expect(mockRead).toHaveBeenCalledWith('user:org:caretaker', false);
  expect(mockRouter.replace).toHaveBeenCalledWith('/tank/assigned/reports');
  expect(mockSave).not.toHaveBeenCalled();
  mockPath = '/tank/assigned/reports';
  await act(async () => tree.update(<RememberView />));
  expect(mockSave).toHaveBeenCalledWith('user:org:caretaker', '/tank/assigned/reports', false);
});
it('does not override an explicit tank deep link', async () => {
  mockPath = '/tank/other/assessment';
  await act(async () => { tree = create(<RememberView />); });
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(mockSave).toHaveBeenCalledWith('user:org:caretaker', mockPath, false);
});
it('does not redirect away from pending invitation handling', async () => {
  mockPending.mockResolvedValue('test-invite-token');
  await act(async () => { tree = create(<RememberView />); });
  expect(mockRouter.replace).not.toHaveBeenCalled();
});
