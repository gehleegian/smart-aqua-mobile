import { act } from 'react';
import { create } from 'react-test-renderer';
import AcceptInviteScreen from '@/app/accept-invite';

const mockReplace = jest.fn();
const mockAccept = jest.fn();
const mockRefresh = jest.fn();
const mockClear = jest.fn();
const mockOrg = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ user: { uid: 'caretaker', email: 'care@example.test' } }) }));
jest.mock('@/services/org-service', () => ({ acceptInvite: (...args: unknown[]) => mockAccept(...args), refreshOrgContext: (...args: unknown[]) => mockRefresh(...args) }));
jest.mock('@/services/org-context', () => ({ readPendingInvite: async () => 'isolated-test-token', clearPendingInvite: () => mockClear(), setActiveOrg: (...args: unknown[]) => mockOrg(...args) }));
jest.mock('@/components/ui', () => {
  const React = jest.requireActual('react');
  const { View, Text, Pressable } = jest.requireActual('react-native');
  return {
    Screen: ({ children }: { children: unknown }) => React.createElement(View, null, children),
    Card: ({ children }: { children: unknown }) => React.createElement(View, null, children),
    Muted: ({ children }: { children: unknown }) => React.createElement(Text, null, children),
    Message: ({ text }: { text: string }) => React.createElement(Text, null, text),
    Loading: () => null,
    Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => React.createElement(Pressable, { onPress, testID }, React.createElement(Text, null, label)),
  };
});
let tree: ReturnType<typeof create>;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAccept.mockResolvedValue({ orgId: 'invited-org', aquariumIds: ['invited-tank'] });
  mockRefresh.mockResolvedValue(undefined); mockClear.mockResolvedValue(undefined);
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); });
const open = async () => { await act(async () => { tree = create(<AcceptInviteScreen />); }); };
const accept = async () => { await act(async () => tree.root.findAll(node => node.props.testID === 'accept-invite' && typeof node.props.onPress === 'function')[0].props.onPress()); };
it('switches to the invited organization and opens its invited aquarium', async () => {
  await open(); await accept();
  expect(mockOrg).toHaveBeenCalledWith('invited-org');
  expect(mockReplace).toHaveBeenCalledWith('/tank/invited-tank');
  expect(mockRefresh.mock.invocationCallOrder[0]).toBeLessThan(mockOrg.mock.invocationCallOrder[0]);
  expect(mockOrg.mock.invocationCallOrder[0]).toBeLessThan(mockReplace.mock.invocationCallOrder[0]);
});
it('retries a failed membership refresh without accepting a used invite twice', async () => {
  mockRefresh.mockRejectedValueOnce(new Error('Retry refresh'));
  await open(); await accept();
  expect(mockClear).not.toHaveBeenCalled(); expect(mockReplace).not.toHaveBeenCalled();
  await accept();
  expect(mockAccept).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/tank/invited-tank');
});
it('opens the scoped dashboard when all invited tanks were removed', async () => {
  mockAccept.mockResolvedValue({ orgId: 'invited-org', aquariumIds: [] });
  await open(); await accept(); expect(mockReplace).toHaveBeenCalledWith('/dashboard');
});
