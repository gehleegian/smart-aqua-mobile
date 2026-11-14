import { act } from 'react';
import { create } from 'react-test-renderer';
import SetupWizard from '@/app/setup/[id]';
import { confirmedHardware, needsHardwareConfirmation, parseHardwareInventory } from '@/utils/hardwareInventory';

const mockGet = jest.fn();
const mockRead = jest.fn();
const mockConfirm = jest.fn();
const mockSave = jest.fn();
const mockReplace = jest.fn();
jest.mock('@/global.css', () => ({}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: 'tank' }), useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/services/org-context', () => ({ useOrg: () => ({ isOwner: true }) }));
jest.mock('@/services/rule-config-service', () => ({ useRuleConfig: () => ({ speciesById: {}, loaded: true }) }));
jest.mock('@/services/firebase-service', () => ({ getAquarium: (...args: unknown[]) => mockGet(...args),
  saveAquariumSetup: (...args: unknown[]) => mockSave(...args), getFirebaseErrorMessage: (err: Error) => err.message }));
jest.mock('@/services/hardware-setup-service', () => ({ readHardwareSetup: (...args: unknown[]) => mockRead(...args),
  confirmHardwareSetup: (...args: unknown[]) => mockConfirm(...args) }));
jest.mock('@/components/themed-text', () => ({ ThemedText: (props: object) => {
  const React = jest.requireActual('react'); const { Text } = jest.requireActual('react-native'); return React.createElement(Text, props);
} }));
jest.mock('@/components/ui', () => {
  const React = jest.requireActual('react'); const { View, Text, Pressable, TextInput } = jest.requireActual('react-native');
  return {
    Screen: ({ children }: { children: unknown }) => React.createElement(View, null, children),
    Card: ({ children, title }: { children: unknown; title?: string }) => React.createElement(View, null, React.createElement(Text, null, title), children),
    Badge: ({ label }: { label: string }) => React.createElement(Text, null, label),
    Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => React.createElement(Pressable, { testID, onPress }, React.createElement(Text, null, label)),
    Field: ({ label, ...props }: { label: string }) => React.createElement(TextInput, { accessibilityLabel: label, ...props }),
    Message: ({ text }: { text: string }) => React.createElement(Text, null, text),
    Loading: ({ label }: { label: string }) => React.createElement(Text, null, label),
    Muted: ({ children }: { children: unknown }) => React.createElement(Text, null, children), Choice: () => null,
  };
});

let tree: ReturnType<typeof create>;
const inventory = { sensors: [{ type: 'ph', count: 1 }], equipment: [] };
const data = (deviceId: string) => ({ id: 'tank', deviceId, status: 'setup', name: 'Tank', tankLengthCm: 50, tankWidthCm: 25,
  tankHeightCm: 30, hasFiltrationSystem: false, fishCount: 1, fishWeightsG: [5] });
// Host/compound nodes can share testIDs; pick the actual callback-bearing node.
const next = async () => { await act(async () => tree.root.findAll(node => node.props.testID === 'setup-next' && typeof node.props.onPress === 'function')[0].props.onPress()); };
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockRead.mockResolvedValue({ deviceId: 'SAQ-TEST-0001', inventory, confirmed: false, source: 'registry' });
  mockConfirm.mockResolvedValue(undefined); mockSave.mockResolvedValue(undefined);
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); });

it('preserves the known six-sensor inventory without defaulting future devices to it', () => {
  expect(confirmedHardware('SAQ-7K3M-9R2X')?.sensors.reduce((sum, sensor) => sum + sensor.count, 0)).toBe(6);
  expect(confirmedHardware('SAQ-HGCA-SJRS')?.sensors.reduce((sum, sensor) => sum + sensor.count, 0)).toBe(6);
  expect(needsHardwareConfirmation('SAQ-TEST-0001', 'setup')).toBe(true);
  expect(() => parseHardwareInventory({ sensors: [{ type: 'ph', count: 1.5 }], equipment: [] })).toThrow();
});

it.each(['SAQ-7K3M-9R2X', 'SAQ-HGCA-SJRS'])('never requests hardware setup for the existing device %s', async deviceId => {
  mockGet.mockResolvedValue(data(deviceId));
  await act(async () => { tree = create(<SetupWizard />); });
  expect(mockRead).not.toHaveBeenCalled();
  await next();
  expect(JSON.stringify(tree.toJSON())).not.toContain('Installed sensors');
  expect(JSON.stringify(tree.toJSON())).not.toContain('2. Hardware');
});

it('new-device checklist blocks continuation until acknowledged, then saves before activation', async () => {
  mockGet.mockResolvedValue(data('SAQ-TEST-0001'));
  await act(async () => { tree = create(<SetupWizard />); });
  await next();
  expect(JSON.stringify(tree.toJSON())).toContain('Installed sensors');
  await next();
  expect(JSON.stringify(tree.toJSON())).toContain('Confirm the installed hardware checklist');
  await act(async () => tree.root.findAll(node => node.props.accessibilityRole === 'checkbox' &&
    node.props.accessibilityLabel === 'I confirm this checklist matches the sensors and equipment installed on this device.')[0].props.onPress());
  await next(); await next(); await next();
  await act(async () => tree.root.findAll(node => node.props.testID === 'setup-finish' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(mockConfirm).toHaveBeenCalledWith('tank', inventory);
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockConfirm.mock.invocationCallOrder[0]).toBeLessThan(mockSave.mock.invocationCallOrder[0]);
  expect(mockReplace).toHaveBeenCalledWith('/tank/tank');
});

it('previously confirmed new setup skips repeating the checklist', async () => {
  mockGet.mockResolvedValue(data('SAQ-TEST-0001'));
  mockRead.mockResolvedValue({ inventory, confirmed: true });
  await act(async () => { tree = create(<SetupWizard />); });
  expect(JSON.stringify(tree.toJSON())).not.toContain('2. Hardware');
  expect(mockConfirm).not.toHaveBeenCalled();
});
