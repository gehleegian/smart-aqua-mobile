import { act, createElement } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import * as fbAuth from 'firebase/auth';
import * as fbFunctions from 'firebase/functions';

import { AppNavigator } from '@/components/app-navigator';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { changeTempPassword, CHANGE_PASSWORD_NETWORK, CHANGE_PASSWORD_STALE, recordAuthEvent } from '@/services/account-service';

const mockOrder: string[] = [];
let mockClaims: Record<string, unknown> = {};
const mockUser = { uid: 'u1', email: 'new@example.com', emailVerified: true, getIdTokenResult: async () => ({ claims: mockClaims }) };
const mockAuth: { currentUser: typeof mockUser | null } = { currentUser: null };
let mockEmit: (user: typeof mockUser | null) => void = () => undefined;
const mockProfile = { id: 'u1', name: 'New User', email: 'new@example.com', role: 'User' };
const mockSignIn = jest.fn();
const mockSignOut = jest.fn(async () => { mockOrder.push('signOut'); });
const mockReplace = jest.fn();
const mockRouter = { replace: mockReplace };

jest.mock('@/firebase', () => ({ get auth() { return mockAuth; }, functions: {}, firebaseConfigurationError: '' }));
jest.mock('@/services/firebase-service', () => ({
  getCurrentUserProfile: async () => mockProfile,
  hasProtectedEmailAccess: async () => true,
  signInUser: (...args: unknown[]) => mockSignIn(...args),
  signOutUser: () => mockSignOut(),
  subscribeToCurrentUserProfile: () => () => undefined,
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: Object.assign(() => 'APP_TABS', { Screen: () => null }),
}));
jest.mock('@/global.css', () => ({}));
jest.mock('@/components/remember-view', () => ({ RememberView: () => null }));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const callable = fbFunctions.httpsCallable as unknown as jest.Mock;
const calls = jest.fn();
let failures: Record<string, unknown> = {};

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockOrder.length = 0;
  failures = {};
  mockClaims = { mustChangePassword: true };
  mockAuth.currentUser = mockUser;
  (fbAuth.onIdTokenChanged as unknown as jest.Mock).mockImplementation((_auth, callback) => {
    mockEmit = callback;
    return () => undefined;
  });
  callable.mockImplementation((_functions, name: string) => async (data: { type?: string }) => {
    calls(name, data);
    mockOrder.push(data.type ?? name);
    if (failures[name]) throw failures[name];
    return { data: {} };
  });
  mockSignIn.mockImplementation(async () => { mockClaims = {}; mockOrder.push('signIn'); return mockProfile; });
});

let api: ReturnType<typeof useAuth>;
let tree: ReactTestRenderer;
function Probe() {
  api = useAuth();
  return createElement(AppNavigator);
}
afterEach(async () => { await act(async () => tree?.unmount()); });

const mount = async () => {
  await act(async () => { tree = create(createElement(AuthProvider, null, createElement(Probe))); });
  await act(async () => mockEmit(mockUser));
};
const content = () => JSON.stringify(tree.toJSON());
const byId = (id: string) => tree.root.findAll((node) => node.props.testID === id && typeof node.type !== 'string')[0];
const fill = (password: string, confirm = password) => act(async () => {
  byId('change-password').props.onChangeText(password);
  byId('change-password-confirm').props.onChangeText(confirm);
});
const submit = () => act(async () => { byId('change-password-submit').props.onPress(); });

it('shows only the change-password screen while the claim is set', async () => {
  await mount();
  expect(content()).toContain('Change your password');
  expect(content()).not.toContain('APP_TABS');
});

it('shows the app when there is no claim', async () => {
  mockClaims = {};
  await mount();
  expect(content()).toContain('APP_TABS');
});

it('applies the shared password rules before calling the server', async () => {
  await mount();
  await fill('abcdefgh');
  await submit();
  expect(content()).toContain('Password must include at least one number.');
  await fill('goldfish1', 'goldfish2');
  await submit();
  expect(content()).toContain('Passwords do not match.');
  expect(calls).not.toHaveBeenCalled();
});

it('changes the password, signs in again with it, logs the login and opens the app', async () => {
  await mount();
  await fill('goldfish1');
  await submit();
  expect(calls).toHaveBeenCalledWith('changeTempPassword', { newPassword: 'goldfish1' });
  expect(mockSignIn).toHaveBeenCalledWith('new@example.com', 'goldfish1');
  expect(mockOrder).toEqual(['changeTempPassword', 'signIn', 'login']);
  expect(content()).toContain('APP_TABS');
  expect(mockReplace).toHaveBeenCalledWith('/dashboard');
});

it('falls back to the login screen with a notice when signing in again fails', async () => {
  await mount();
  mockSignIn.mockRejectedValueOnce(new Error('offline'));
  await fill('goldfish1');
  await submit();
  expect(mockSignOut).toHaveBeenCalled();
  expect(api.notice).toBe('Password changed. Sign in with your new password.');
});

it('keeps the screen and explains a failed change', async () => {
  await mount();
  failures.changeTempPassword = Object.assign(new Error('expired'), { code: 'functions/failed-precondition' });
  await fill('goldfish1');
  await submit();
  expect(content()).toContain('ask your owner to resend it');
  expect(mockSignIn).not.toHaveBeenCalled();
});

it.each([
  ['functions/failed-precondition', 'x', CHANGE_PASSWORD_STALE],
  ['functions/unauthenticated', 'x', CHANGE_PASSWORD_STALE],
  ['functions/invalid-argument', 'Choose a password different from the temporary one.', 'Choose a password different from the temporary one.'],
  ['functions/unavailable', 'x', CHANGE_PASSWORD_NETWORK],
  ['functions/internal', 'internal', 'The password could not be changed. Try again.'],
])('maps %s from changeTempPassword', async (code, message, expected) => {
  failures.changeTempPassword = Object.assign(new Error(message), { code });
  await expect(changeTempPassword('goldfish1')).rejects.toThrow(expected);
});

it('logs login after sign-in, but not for a temporary password', async () => {
  mockClaims = {};
  await mount();
  mockSignIn.mockImplementation(async () => mockProfile);
  await act(async () => { await api.signIn('new@example.com', 'goldfish1'); });
  expect(calls).toHaveBeenCalledWith('recordAuthEvent', { type: 'login' });

  calls.mockClear();
  mockClaims = { mustChangePassword: true };
  let result: unknown;
  await act(async () => { result = await api.signIn('new@example.com', 'Temp1234'); });
  expect(result).toMatchObject({ mustChangePassword: true });
  expect(calls).not.toHaveBeenCalled();
});

it('logs logout before signing out, and signs out even if logging fails', async () => {
  mockClaims = {};
  await mount();
  await act(async () => { await api.signOut(); });
  expect(mockOrder).toEqual(['logout', 'signOut']);
  failures.recordAuthEvent = new Error('down');
  await act(async () => { await api.signOut(); });
  expect(mockSignOut).toHaveBeenCalledTimes(2);
});

it('ignores recordAuthEvent failures and skips it when signed out', async () => {
  failures.recordAuthEvent = new Error('down');
  await expect(recordAuthEvent('login')).resolves.toBeUndefined();
  mockAuth.currentUser = null;
  calls.mockClear();
  await recordAuthEvent('logout');
  expect(calls).not.toHaveBeenCalled();
});
