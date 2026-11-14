import { act } from 'react';
import { create } from 'react-test-renderer';
import { MonitoringNotice, MonitoringProblems } from '@/components/monitoring-attention';
import { monitoringAttention } from '@/utils/monitoring-attention';
import type { AquariumConditionAssessment, DeviceTelemetry } from '@/types/domain';

jest.mock('@/components/themed-text', () => ({ ThemedText: (props: object) => {
  const React = jest.requireActual('react'); const { Text } = jest.requireActual('react-native'); return React.createElement(Text, props);
} }));
jest.mock('@/components/ui', () => {
  const React = jest.requireActual('react'); const { View, Text, Pressable } = jest.requireActual('react-native');
  return {
    Card: ({ title, children }: { title: string; children: unknown }) => React.createElement(View, null, React.createElement(Text, null, title), children),
    Muted: (props: object) => React.createElement(Text, props),
    Message: ({ text }: { text: string }) => React.createElement(Text, null, text),
    SeverityBadge: ({ severity }: { severity: string }) => React.createElement(Text, null, severity),
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => React.createElement(Pressable, { accessibilityLabel: label, onPress }, React.createElement(Text, null, label)),
  };
});
let tree: ReturnType<typeof create>;
beforeEach(() => { (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(async () => { if (tree) await act(async () => tree.unmount()); });
const fixture = { source: 'live', parameters: [{ parameter: 'ph', label: 'pH', severity: 'critical', value: 8, message: 'Existing assessment explanation' }] } as AquariumConditionAssessment;
const telemetry = { ph: 8, phReadingValid: true } as DeviceTelemetry;
it('warning guidance routes through its recommendation callback and shows existing configured limits', async () => {
  const callback = jest.fn();
  const attention = monitoringAttention(fixture, telemetry, 'live');
  await act(async () => { tree = create(<><MonitoringNotice attention={attention} onRecommendations={callback} onAssessment={() => {}} /><MonitoringProblems attention={attention} thresholds={{ values: { ph: { min: 7, max: 8 } } } as never} /></>); });
  const output = JSON.stringify(tree.toJSON());
  expect(output).toContain('Check Recommendations'); expect(output).toContain('Readings needing attention');
  expect(output).toContain('minimum 7, maximum 8');
  await act(async () => tree.root.findAll(node => node.props?.accessibilityLabel === 'Check Recommendations' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(callback).toHaveBeenCalledTimes(1);
});
it('fault-only display explains sensor checking and links to assessment, not cleaning', async () => {
  const callback = jest.fn();
  const attention = monitoringAttention(fixture, { ...telemetry, phReadingValid: false }, 'live');
  await act(async () => { tree = create(<MonitoringNotice attention={attention} onRecommendations={() => {}} onAssessment={callback} />); });
  const output = JSON.stringify(tree.toJSON());
  expect(output).toContain('Sensor check needed'); expect(output).not.toContain('Critical condition detected');
  await act(async () => tree.root.findAll(node => node.props?.accessibilityLabel === 'Check Assessment' && typeof node.props.onPress === 'function')[0].props.onPress());
  expect(callback).toHaveBeenCalledTimes(1);
});
it('stale/offline notice does not retain critical water styling or findings', async () => {
  const attention = monitoringAttention(fixture, telemetry, 'unavailable');
  await act(async () => { tree = create(<><MonitoringNotice attention={attention} onRecommendations={() => {}} onAssessment={() => {}} /><MonitoringProblems attention={attention} thresholds={null} /></>); });
  const output = JSON.stringify(tree.toJSON());
  expect(output).toContain('connection/data issue'); expect(output).not.toContain('Readings needing attention');
});
