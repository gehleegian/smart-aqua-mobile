import { act, createElement } from 'react';
import { Text } from 'react-native';
import { create } from 'react-test-renderer';
import { DisclosureCard } from '@/components/disclosure-card';
import { AlertDateFilter } from '@/components/alert-date-filter';
import { AquariumControlPanel } from '@/components/aquarium-control-panel';
import { CommandHistory } from '@/components/command-status';
import { AlertList } from '@/components/alert-list';
import { RecommendationsPanel } from '@/components/condition';
import type { Aquarium } from '@/types/domain';

jest.setTimeout(30000);
const mockUnsubscribe = jest.fn();
const mockMarkRead = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
const mockDismiss = jest.fn<Promise<void>, unknown[]>(() => Promise.resolve());
const mockPush = jest.fn();
const mockLogSubscriptions = new Map<string, (items: unknown[]) => void>();
const mockAlertSubscriptions = new Map<string, (items: unknown[]) => void>();
const mockRecommendationSubscriptions = new Map<string, (items: unknown[]) => void>();
const mockControls = {
  mode: 'manual', error: '', busy: false,
  settings: { enabled: false, feedingTimes: ['08:00'], lightOnTime: '06:00', lightOffTime: '18:00', filtrationStartTime: '07:00', filtrationRuntimeHours: 8 },
  actionDisplays: {
    feeder: { label: 'Feed', status: 'Ready', disabled: false },
    light: { label: 'Turn on', status: 'Off', disabled: false },
    filter: { label: 'Turn on', status: 'Inactive', disabled: false },
  },
  changeMode: jest.fn(), runManualAction: jest.fn(), toggleAutomation: jest.fn(), saveSchedule: jest.fn(),
};

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));
jest.mock('@/global.css', () => ({}));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('@/hooks/use-aquarium-control', () => ({ useAquariumControl: () => mockControls }));
jest.mock('@/services/firebase-service', () => ({ subscribeToCommandState: () => mockUnsubscribe }));
jest.mock('@/services/monitoring-service', () => ({
  subscribeToCommandLog: (id: string, callback: (items: unknown[]) => void) => { mockLogSubscriptions.set(id, callback); return mockUnsubscribe; },
  subscribeToAlertRecords: (id: string, callback: (items: unknown[]) => void) => { mockAlertSubscriptions.set(id, callback); return mockUnsubscribe; },
  subscribeToRecommendations: (id: string, callback: (items: unknown[]) => void) => { mockRecommendationSubscriptions.set(id, callback); return mockUnsubscribe; },
  markAlertRead: (...args: unknown[]) => mockMarkRead(...args),
  dismissRecommendation: (...args: unknown[]) => mockDismiss(...args),
  commandLabel: (type: string) => type,
  MAINTENANCE_TYPES: [],
}));

const aquarium: Aquarium = { id: 'a', name: 'Tank', ownerId: 'u', ownerName: 'Owner', species: [], feeder: 'Inactive', light: 'Off', filter: 'Inactive' };
let tree: ReturnType<typeof create>;
const content = () => JSON.stringify(tree.toJSON());
const button = (testID: string) => tree.root.findByProps({ testID, accessibilityRole: 'button' });

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockLogSubscriptions.clear();
  mockAlertSubscriptions.clear();
  mockRecommendationSubscriptions.clear();
});
afterEach(async () => { if (tree) await act(async () => tree.unmount()); });

it('disclosures start closed and opening/closing is local state only', async () => {
  await act(async () => { tree = create(<DisclosureCard title="Details" testID="details"><Text>Private details</Text></DisclosureCard>); });
  expect(content()).not.toContain('Private details');
  expect(button('details').props.accessibilityState.expanded).toBe(false);
  await act(async () => button('details').props.onPress());
  expect(content()).toContain('Private details');
  await act(async () => button('details').props.onPress());
  expect(content()).not.toContain('Private details');
  expect(mockMarkRead).not.toHaveBeenCalled();
  expect(mockDismiss).not.toHaveBeenCalled();
});

it('command history collapses without dropping any of the loaded entries', async () => {
  await act(async () => { tree = create(createElement(CommandHistory, { aquariumId: 'a' })); });
  await act(async () => mockLogSubscriptions.get('a')?.(Array.from({ length: 30 }, (_, i) => ({ id: String(i), type: `Command ${i}`, status: 'done', source: 'manual', requestedByName: 'Owner', requestedAt: 1000 }))));
  expect(content()).not.toContain('Command 29');
  await act(async () => button('command-history-toggle').props.onPress());
  expect(content()).toContain('Command 29');
  expect(content()).toContain('Command 0');
  expect(mockMarkRead).not.toHaveBeenCalled();
});

it('command histories reset on aquarium change and ignore old callbacks', async () => {
  await act(async () => { tree = create(createElement(CommandHistory, { aquariumId: 'a' })); });
  const oldCallback = mockLogSubscriptions.get('a');
  await act(async () => oldCallback?.([{ id: 'old', type: 'Other aquarium command', status: 'done' }]));
  await act(async () => button('command-history-toggle').props.onPress());
  await act(async () => tree.update(createElement(CommandHistory, { aquariumId: 'b' })));
  await act(async () => oldCallback?.([{ id: 'late', type: 'Late other aquarium command', status: 'done' }]));
  expect(content()).not.toContain('Other aquarium command');
  expect(content()).not.toContain('Late other aquarium command');
  expect(button('command-history-toggle').props.accessibilityState.expanded).toBe(false);
  expect(mockUnsubscribe).toHaveBeenCalled();
});

it('shows five alerts first, expands the rest and marks read only from the explicit button', async () => {
  await act(async () => { tree = create(createElement(AlertList, { aquariums: [aquarium] })); });
  await act(async () => mockAlertSubscriptions.get('a')?.(Array.from({ length: 7 }, (_, i) => ({ id: `alert-${i}`, aquariumId: 'a', title: `Alert number ${i}`, message: 'Check tank', severity: 'warning', lastDetectedAt: 10000 - i, resolvedAt: null, isRead: false, occurrences: 1 }))));
  expect(content()).toContain('Alert number 4');
  expect(content()).not.toContain('Alert number 5');
  await act(async () => button('more-alerts').props.onPress());
  expect(content()).toContain('Alert number 6');
  expect(mockMarkRead).not.toHaveBeenCalled();
  const toggle = tree.root.findAllByProps({ accessibilityHint: 'Expands details' })[0];
  await act(async () => toggle.props.onPress());
  expect(mockMarkRead).not.toHaveBeenCalled();
  await act(async () => button('alert-read-alert-0').props.onPress());
  expect(mockMarkRead).toHaveBeenCalledTimes(1);
  expect(mockMarkRead).toHaveBeenCalledWith('alert-0');
  expect(mockPush).not.toHaveBeenCalled();
});

it('filters only loaded alerts by date and can clear the filter', async () => {
  await act(async () => { tree = create(createElement(AlertList, { aquariums: [aquarium] })); });
  await act(async () => mockAlertSubscriptions.get('a')?.([
    { id: 'today', aquariumId: 'a', title: 'Selected day alert', severity: 'warning', lastDetectedAt: Date.UTC(2026, 10, 8, 16), resolvedAt: null, isRead: true, occurrences: 1 },
    { id: 'yesterday', aquariumId: 'a', title: 'Previous day alert', severity: 'warning', lastDetectedAt: Date.UTC(2026, 10, 8, 15), resolvedAt: null, isRead: true, occurrences: 1 },
  ]));
  await act(async () => tree.root.findByType(AlertDateFilter).props.onChange('2026-11-09'));
  expect(content()).toContain('Selected day alert');
  expect(content()).not.toContain('Previous day alert');
  await act(async () => tree.root.findByType(AlertDateFilter).props.onChange(''));
  expect(content()).toContain('Previous day alert');
  expect(mockMarkRead).not.toHaveBeenCalled();
});

it('opens the calendar and chooses a date without writing an alert record', async () => {
  const onChange = jest.fn();
  await act(async () => { tree = create(<AlertDateFilter value="2026-11-09" onChange={onChange} />); });
  await act(async () => button('alert-date-filter').props.onPress());
  const { displayAlertDate } = jest.requireActual('@/utils/alerts-presentation');
  await act(async () => tree.root.findByProps({ accessibilityRole: 'button', accessibilityLabel: displayAlertDate('2026-11-10') }).props.onPress());
  expect(onChange).toHaveBeenCalledWith('2026-11-10');
  expect(mockMarkRead).not.toHaveBeenCalled();
});

it('keeps equipment handlers explicit: schedule expansion sends nothing, Feed calls only Feed', async () => {
  await act(async () => { tree = create(<AquariumControlPanel aquarium={aquarium} onChanged={jest.fn()} canEditSchedule />); });
  expect(mockControls.runManualAction).not.toHaveBeenCalled();
  await act(async () => tree.root.findByProps({ accessibilityRole: 'button', accessibilityLabel: 'Automation schedule' }).props.onPress());
  expect(mockControls.changeMode).not.toHaveBeenCalled();
  expect(mockControls.toggleAutomation).not.toHaveBeenCalled();
  expect(mockControls.saveSchedule).not.toHaveBeenCalled();
  await act(async () => button('control-feeder').props.onPress());
  expect(mockControls.runManualAction).toHaveBeenCalledTimes(1);
  expect(mockControls.runManualAction).toHaveBeenCalledWith('feeder');
});

it('keeps recommendations closed until opened and does not apply or dismiss on expansion', async () => {
  await act(async () => { tree = create(createElement(RecommendationsPanel, { aquariumId: 'a', aquariumName: 'Tank' })); });
  await act(async () => mockRecommendationSubscriptions.get('a')?.([{ id: 'r', aquariumId: 'a', status: 'pending', ruleStatus: 'approved', title: 'Review this recommendation', severity: 'warning', action: 'Check equipment' }]));
  expect(content()).not.toContain('Review this recommendation');
  await act(async () => button('recommendations-toggle').props.onPress());
  expect(content()).toContain('Review this recommendation');
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(mockMarkRead).not.toHaveBeenCalled();
});
