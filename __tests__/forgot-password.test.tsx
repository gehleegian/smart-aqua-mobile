import { act, createElement } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { httpsCallable } from 'firebase/functions';

import {
  PASSWORD_RESET_INVALID_EMAIL,
  PASSWORD_RESET_NETWORK_ERROR,
  PASSWORD_RESET_SENT_MESSAGE,
  PASSWORD_RESET_UNAVAILABLE,
  requestPasswordReset,
} from '@/services/password-reset-service';
import ForgotPasswordScreen from '@/app/forgot-password';

const { apkFileName, appVersion } = require('../scripts/app-version.js');

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }),
}));
jest.mock('@/global.css', () => ({}));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/firebase', () => ({ functions: { region: 'asia-southeast1' } }));

const mockCallable = jest.fn();
const httpsCallableMock = httpsCallable as unknown as jest.Mock;

beforeEach(() => {
  mockCallable.mockReset();
  mockBack.mockReset();
  mockReplace.mockReset();
  mockCanGoBack = true;
  httpsCallableMock.mockReset();
  httpsCallableMock.mockImplementation(() => mockCallable);
});

const codeError = (code: string) => Object.assign(new Error(code), { code });

describe('requestPasswordReset service', () => {
  it('calls the requestPasswordReset callable with a trimmed, lower-cased email', async () => {
    mockCallable.mockResolvedValue({ data: { ok: true } });
    await expect(requestPasswordReset('  Owner@Example.com ')).resolves.toEqual({ ok: true, message: PASSWORD_RESET_SENT_MESSAGE });
    expect(httpsCallableMock).toHaveBeenCalledWith({ region: 'asia-southeast1' }, 'requestPasswordReset');
    expect(mockCallable).toHaveBeenCalledWith({ email: 'owner@example.com' });
  });

  it('rejects an invalid email without calling the server', async () => {
    await expect(requestPasswordReset('not-an-email')).resolves.toEqual({ ok: false, error: PASSWORD_RESET_INVALID_EMAIL });
    await expect(requestPasswordReset('   ')).resolves.toEqual({ ok: false, error: PASSWORD_RESET_INVALID_EMAIL });
    expect(mockCallable).not.toHaveBeenCalled();
  });

  it('maps a server invalid-argument to the invalid email message', async () => {
    mockCallable.mockRejectedValue(codeError('functions/invalid-argument'));
    await expect(requestPasswordReset('a@b.co')).resolves.toEqual({ ok: false, error: PASSWORD_RESET_INVALID_EMAIL });
  });

  it.each(['functions/unavailable', 'functions/deadline-exceeded', 'auth/network-request-failed'])('maps %s to a network error', async (code) => {
    mockCallable.mockRejectedValue(codeError(code));
    await expect(requestPasswordReset('a@b.co')).resolves.toEqual({ ok: false, error: PASSWORD_RESET_NETWORK_ERROR });
  });

  it.each(['functions/not-found', 'functions/internal', 'functions/resource-exhausted'])('maps %s to service unavailable, not the generic success', async (code) => {
    mockCallable.mockRejectedValue(codeError(code));
    await expect(requestPasswordReset('owner@example.com')).resolves.toEqual({ ok: false, error: PASSWORD_RESET_UNAVAILABLE });
  });
});

describe('ForgotPasswordScreen', () => {
  const render = () => {
    let tree!: ReactTestRenderer;
    act(() => { tree = create(createElement(ForgotPasswordScreen)); });
    return tree;
  };
  const byId = (tree: ReactTestRenderer, id: string) => tree.root.findAll((node) => node.props.testID === id && typeof node.type !== 'string')[0];
  const text = (tree: ReactTestRenderer, id: string) => (byId(tree, id)?.findAll((node) => typeof node.props.children === 'string').map((node) => node.props.children).join(' ') ?? '');
  const submit = async (tree: ReactTestRenderer, email: string) => {
    act(() => { byId(tree, 'reset-email').props.onChangeText(email); });
    await act(async () => { byId(tree, 'reset-submit').props.onPress(); });
  };

  it('shows the generic success message after the callable succeeds', async () => {
    mockCallable.mockResolvedValue({ data: {} });
    const tree = render();
    await submit(tree, 'owner@example.com');
    expect(mockCallable).toHaveBeenCalledWith({ email: 'owner@example.com' });
    expect(text(tree, 'reset-success')).toContain('If an account exists');
    expect(byId(tree, 'reset-error')).toBeUndefined();
  });

  it('shows an error for an invalid email', async () => {
    const tree = render();
    await submit(tree, 'bad');
    expect(text(tree, 'reset-error')).toContain(PASSWORD_RESET_INVALID_EMAIL);
    expect(byId(tree, 'reset-success')).toBeUndefined();
  });

  it('shows a network error when the server is unreachable', async () => {
    mockCallable.mockRejectedValue(codeError('functions/unavailable'));
    const tree = render();
    await submit(tree, 'owner@example.com');
    expect(text(tree, 'reset-error')).toContain(PASSWORD_RESET_NETWORK_ERROR);
  });

  it('shows service unavailable when the callable is not deployed', async () => {
    mockCallable.mockRejectedValue(codeError('functions/not-found'));
    const tree = render();
    await submit(tree, 'owner@example.com');
    expect(text(tree, 'reset-error')).toContain(PASSWORD_RESET_UNAVAILABLE);
    expect(byId(tree, 'reset-success')).toBeUndefined();
  });

  it('links back to the login screen', () => {
    const tree = render();
    act(() => { byId(tree, 'reset-back-to-login').props.onPress(); });
    expect(mockBack).toHaveBeenCalled();
    mockCanGoBack = false;
    act(() => { byId(tree, 'reset-back-to-login').props.onPress(); });
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });
});

describe('app versioning', () => {
  it('reads version and versionCode from app.json and names the APK after them', () => {
    const { version, versionCode } = appVersion();
    expect(version).toBe('1.0.0');
    expect(versionCode).toBeGreaterThanOrEqual(2);
    expect(apkFileName('production')).toBe(`smartaqua-pro-v${version}-${versionCode}.apk`);
    expect(apkFileName('emulator')).toBe(`smartaqua-pro-v${version}-${versionCode}-emulator.apk`);
  });
});
