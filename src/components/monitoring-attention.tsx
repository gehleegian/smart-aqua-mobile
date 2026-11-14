import { View } from 'react-native';
import { Button, Card, Message, Muted, SeverityBadge } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import type { EffectiveThresholds, WaterParameter } from '@/utils/monitoringAssessmentCore';
import type { monitoringAttention } from '@/utils/monitoring-attention';

type Attention = ReturnType<typeof monitoringAttention>;
export function MonitoringNotice({ attention, onRecommendations, onAssessment }: { attention: Attention; onRecommendations: () => void; onAssessment: () => void }) {
  if (!attention.live) return <Message text="Fresh monitoring data is unavailable. Current water conditions cannot be confirmed. This is a connection/data issue, not evidence of a water problem." />;
  if (!attention.findings.length && !attention.faults.length) return null;
  const hasFindings = attention.findings.length > 0;
  return <Card title={hasFindings ? attention.severity === 'critical' ? 'Critical condition detected' : 'Warning: this aquarium needs attention' : 'Sensor check needed'}>
    <Message tone={attention.severity === 'critical' ? 'danger' : 'warning'} text={hasFindings ? 'Review the affected readings below. Check Recommendations for guidance on what to do next.' : 'Invalid sensor samples are not water-condition problems. Check the assessment before taking action.'} />
    <Button label={hasFindings ? 'Check Recommendations' : 'Check Assessment'} onPress={hasFindings ? onRecommendations : onAssessment} />
  </Card>;
}
const waterKeys: Record<string, WaterParameter> = { temperature: 'temperatureC', waterLevel: 'waterLevelPercent', ph: 'ph', tds: 'tdsPpm', turbidity: 'turbidity' };
export function MonitoringProblems({ attention, thresholds }: { attention: Attention; thresholds: EffectiveThresholds | null }) {
  if (!attention.live) return null;
  return <>
    {attention.findings.length ? <Card title="Readings needing attention">{attention.findings.map(item => {
      const range = thresholds?.values[waterKeys[item.parameter]];
      const limits = typeof item.value !== 'number' ? '' : !range ? 'Configured limits unavailable.' : `Configured limits: ${range.min !== undefined ? `minimum ${range.min}` : ''}${range.min !== undefined && range.max !== undefined ? ', ' : ''}${range.max !== undefined ? `maximum ${range.max}` : ''}${item.unit ? ` ${item.unit}` : ''}`;
      return <View key={item.parameter} style={{ gap: 6, paddingVertical: 8 }}>
        <ThemedText type="smallBold">{item.label}</ThemedText><SeverityBadge severity={item.severity} />
        <Muted>Assessed value: {String(item.value)}{typeof item.value === 'number' && item.unit ? ` ${item.unit}` : ''}</Muted>
        {limits ? <Muted>{limits}</Muted> : null}<Muted>{item.message}</Muted>
      </View>;
    })}</Card> : null}
    {attention.faults.length ? <Card title="Sensor checks needed">{attention.faults.map(item => <View key={item.parameter}><ThemedText type="smallBold">{item.label}: sensor check needed</ThemedText><Muted>{item.message}</Muted></View>)}</Card> : null}
  </>;
}
