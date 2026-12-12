import { act, createElement } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import * as firestore from 'firebase/firestore';

import { AppBootstrap } from '@/components/app-bootstrap';
import { getFirebaseErrorMessage, saveAutomationSettings, saveManualSystemStatus, updateAquariumProfile } from '@/services/firebase-service';

const mockPush = jest.fn();
const mockRouter = { push: mockPush };
const mockSetRead = jest.fn<Promise<void>, [string, boolean]>(() => Promise.resolve());
let mockSession: { user: { uid: string } | null } = { user: null };
let mockTap: (response: unknown) => void = () => undefined;
const response = (data: Record<string, string>) => ({ notification: { request: { content: { data } } } });

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ profile: null, emailAccessAllowed: false, loading: false, mustChangePassword: false, ...mockSession }) }));
jest.mock('@/services/inbox-service', () => ({ setNotificationRead: (id: string, read: boolean) => mockSetRead(id, read) }));
jest.mock('@/services/org-service', () => ({ refreshOrgContext: jest.fn() }));
jest.mock('@/firebase', () => ({ auth: { currentUser: { uid: 'owner1', emailVerified: true } }, db: {}, rtdb: {}, functions: {}, firebaseConfigurationError: '' }));
jest.mock('@/firebase-emulators', () => ({ usingEmulators: false }));
jest.mock('@/services/org-context', () => ({
  clearOrgContext: jest.fn(),
  getActiveMembership: () => ({ orgId: 'org1', role: 'owner', org: { status: 'active' } }),
}));
jest.mock('@/services/load-notifications', () => ({ loadNotifications: async () => ({
  setNotificationHandler: jest.fn(),
  getLastNotificationResponseAsync: async () => null,
  addNotificationResponseReceivedListener: (listener: (value: unknown) => void) => {
    mockTap = listener;
    return { remove: jest.fn() };
  },
}) }));

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
});

it('opens the tapped screen and marks it read, waiting for the session if needed', async () => {
  mockSession = { user: null };
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(createElement(AppBootstrap)); });
  await act(async () => mockTap(response({ notificationId: 'n1', page: 'maintenance', aquariumId: 'tankA' })));
  expect(mockPush).toHaveBeenCalledWith('/tank/tankA');
  expect(mockSetRead).not.toHaveBeenCalled();
  mockSession = { user: { uid: 'owner1' } };
  await act(async () => tree.update(createElement(AppBootstrap)));
  expect(mockSetRead).toHaveBeenCalledWith('n1', true);
  await act(async () => tree.unmount());
});

it.each([
  ['automation settings', () => saveAutomationSettings('tankA', { enabled: true, feedingTimes: ['08:00'], lightOnTime: '06:00', lightOffTime: '18:00', filtrationStartTime: '07:00', filtrationRuntimeHours: 8 })],
  ['manual status', () => saveManualSystemStatus('tankA', { feeder: 'Inactive', light: 'On', filter: 'Active' })],
  ['thresholds', () => updateAquariumProfile('tankA', { thresholdOverrides: {} } as never)],
])('stamps updatedBy when writing %s', async (_label, write) => {
  const update = jest.fn();
  const set = jest.fn();
  (firestore.writeBatch as unknown as jest.Mock).mockReturnValue({ update, set, commit: jest.fn(() => Promise.resolve()) });
  (firestore.doc as unknown as jest.Mock).mockImplementation((_db, name, id) => `${name}/${id}`);
  (firestore.getDoc as unknown as jest.Mock).mockImplementation(async (path: string) => ({
    id: path.split('/')[1],
    ref: path,
    exists: () => true,
    data: () => (path.startsWith('users/') ? { role: 'User' } : { orgId: 'org1', ownerId: 'owner1' }),
  }));
  await write();
  expect(update).toHaveBeenCalledWith('aquariums/tankA', expect.objectContaining({ updatedBy: 'owner1' }));
  expect(set.mock.calls[0][1]).not.toHaveProperty('updatedBy');
});

it('explains a disabled temporary account at login', () => {
  expect(getFirebaseErrorMessage({ code: 'auth/user-disabled' }, 'x')).toBe('Your temporary password expired. Ask your owner to resend it.');
});
