import type { AquariumConditionAssessment, DeviceTelemetry } from '@/types/domain';
import { evaluateTelemetryValidity } from './monitoringAssessmentCore';

const keys = { temperature: 'temperatureC', waterLevel: 'waterLevelPercent', ph: 'ph', tds: 'tdsPpm', turbidity: 'turbidity' } as const;
const labels = { temperature: 'Temperature', waterLevel: 'Water level', ph: 'pH', tds: 'TDS', turbidity: 'Turbidity' };
export function monitoringAttention(assessment: AquariumConditionAssessment | null, telemetry: DeviceTelemetry | null | undefined, source: string) {
  const live = source === 'live' && assessment?.source === 'live';
  const validity = evaluateTelemetryValidity(telemetry ?? {});
  const faults = live ? Object.entries(validity).flatMap(([key, value]) => key !== 'allValid' && typeof value === 'object' && value.status === 'invalid'
    ? [{ parameter: key, label: labels[key as keyof typeof labels] ?? key, message: value.reason ?? 'Check this sensor before interpreting its reading.' }] : []) : [];
  const findings = live ? (assessment?.parameters ?? []).filter(item => !item.notMonitored && item.value !== null
    && (item.severity === 'warning' || item.severity === 'critical')
    && (!(item.parameter in keys) || validity[item.parameter as keyof typeof keys].status === 'valid'))
    .sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical')) : [];
  return { live, faults, findings, severity: findings.some(item => item.severity === 'critical') ? 'critical' as const : 'warning' as const };
}
