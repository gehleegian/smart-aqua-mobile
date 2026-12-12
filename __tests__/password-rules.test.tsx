import { act, createElement } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';

import SignupScreen from '@/app/signup';
import { MIN_PASSWORD_LENGTH, newPasswordError, passwordRuleError } from '@/utils/passwordRules';

const mockSignUp = jest.fn<Promise<void>, [string, string, string]>(() => Promise.resolve());
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
jest.mock('@/global.css', () => ({}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ firebaseError: '', signUp: mockSignUp }) }));
jest.mock('@/services/firebase-service', () => ({ getFirebaseErrorMessage: (_e: unknown, fallback: string) => fallback }));

describe('new password rules', () => {
  it('requires at least 8 characters, a letter and a number', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(passwordRuleError('abc123')).toBe('Password must be at least 8 characters.');
    expect(passwordRuleError('abcd12x')).toBe('Password must be at least 8 characters.');
    expect(passwordRuleError('12345678')).toBe('Password must include at least one letter.');
    expect(passwordRuleError('abcdefgh')).toBe('Password must include at least one number.');
    expect(passwordRuleError('abcdefg1')).toBeNull();
    expect(passwordRuleError('PASSWORD9')).toBeNull();
    expect(passwordRuleError('tank-pass 2026!')).toBeNull();
  });

  it('checks both fields, the rule, then the match', () => {
    expect(newPasswordError('', '')).toBe('Please fill in both password fields.');
    expect(newPasswordError('short1', 'short1')).toBe('Password must be at least 8 characters.');
    expect(newPasswordError('goldfish1', 'goldfish2')).toBe('Passwords do not match.');
    expect(newPasswordError('goldfish1', 'goldfish1')).toBeNull();
  });
});

describe('SignupScreen password validation', () => {
  beforeEach(() => { mockSignUp.mockClear(); mockReplace.mockClear(); });

  const render = () => {
    let tree!: ReactTestRenderer;
    act(() => { tree = create(createElement(SignupScreen)); });
    return tree;
  };
  const byId = (tree: ReactTestRenderer, id: string) => tree.root.findAll((node) => node.props.testID === id && typeof node.type !== 'string')[0];
  const allText = (tree: ReactTestRenderer) => tree.root.findAll((node) => typeof node.props.children === 'string').map((node) => node.props.children).join(' | ');
  const fill = (tree: ReactTestRenderer, password: string, confirm = password) => act(() => {
    byId(tree, 'signup-name').props.onChangeText('Tank Owner');
    byId(tree, 'signup-email').props.onChangeText('owner@example.com');
    byId(tree, 'signup-password').props.onChangeText(password);
    byId(tree, 'signup-confirm-password').props.onChangeText(confirm);
  });
  const submit = (tree: ReactTestRenderer) => act(async () => { byId(tree, 'signup-submit').props.onPress(); });

  it.each([
    ['abc123', 'Password must be at least 8 characters.'],
    ['12345678', 'Password must include at least one letter.'],
    ['abcdefgh', 'Password must include at least one number.'],
  ])('blocks %s with an inline error and does not create the account', async (password, message) => {
    const tree = render();
    fill(tree, password);
    expect(byId(tree, 'signup-password-rule')).toBeDefined();
    expect(allText(tree)).toContain(message);
    await submit(tree);
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('accepts a valid password and creates the account', async () => {
    const tree = render();
    fill(tree, 'goldfish1');
    expect(byId(tree, 'signup-password-rule')).toBeUndefined();
    await submit(tree);
    expect(mockSignUp).toHaveBeenCalledWith('Tank Owner', 'owner@example.com', 'goldfish1');
    expect(mockReplace).toHaveBeenCalledWith('/verify-email');
  });

  it('still reports mismatched passwords', async () => {
    const tree = render();
    fill(tree, 'goldfish1', 'goldfish2');
    await submit(tree);
    expect(allText(tree)).toContain('Passwords do not match.');
    expect(mockSignUp).not.toHaveBeenCalled();
  });
});
