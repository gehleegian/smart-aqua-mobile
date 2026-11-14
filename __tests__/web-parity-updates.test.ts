import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { monitoringAttention } from '@/utils/monitoring-attention';
import { inventoryDevice, inventoryTelemetry, inventoryStatus, inventorySensorStatuses, joinInventory } from '@/utils/deviceInventory';
import { readView, saveView, safeView, readReportSelection, saveReportSelection, resolveSelectedReport } from '@/services/last-view';
import type { AquariumConditionAssessment, DeviceTelemetry } from '@/types/domain';

// Isolated test fixtures only: never uploaded to Firebase or physical devices.
const telemetry = { online: true, updatedAt: 1794600000000, ph: 8, phReadingValid: true, tdsPpm: 400, tdsReadingValid: true } as DeviceTelemetry;
function assessment(parameters: unknown[]): AquariumConditionAssessment {
  return { source: 'live', parameters } as AquariumConditionAssessment;
}
const warning = { parameter: 'tds', label: 'TDS', severity: 'warning', value: 400, message: 'Existing assessment finding' };
const critical = { parameter: 'ph', label: 'pH', severity: 'critical', value: 8, message: 'Existing assessment finding' };
it('newly generated reports take priority over remembered report selection', () => {
  const reports = [{ id: 'new-report' }, { id: 'saved-report' }];
  expect(resolveSelectedReport(reports, 'saved-report', 'saved-report', 'new-report')?.id).toBe('new-report');
  expect(resolveSelectedReport(reports, null, 'saved-report')?.id).toBe('saved-report');
  expect(resolveSelectedReport(reports, 'deleted-report', null)?.id).toBe('new-report');
  expect(resolveSelectedReport([], 'deleted-report', null)).toBeNull();
});
it('Monitoring lists critical findings first without mutating the assessment', () => {
  const a = assessment([warning, critical]);
  const result = monitoringAttention(a, telemetry, 'live');
  expect(result.findings.map(item => item.parameter)).toEqual(['ph', 'tds']);
  expect(result.severity).toBe('critical');
  expect(a.parameters[0].parameter).toBe('tds');
});
it('invalid, missing and unmonitored sensor samples do not become water warnings', () => {
  const result = monitoringAttention(assessment([critical, { ...warning, notMonitored: true }]), { ...telemetry, phReadingValid: false }, 'live');
  expect(result.findings).toEqual([]);
  expect(result.faults.some(item => item.parameter === 'ph')).toBe(true);
  expect(monitoringAttention(assessment([critical]), null, 'live').findings).toEqual([]);
});
it('offline data and normal recovery remove problem findings', () => {
  expect(monitoringAttention(assessment([critical]), telemetry, 'unavailable')).toMatchObject({ findings: [], faults: [], live: false });
  expect(monitoringAttention(assessment([{ ...critical, severity: 'normal' }]), telemetry, 'live').findings).toEqual([]);
});
it('inventory matches the web physical counts and never retains sensor values or credentials', () => {
  const d = inventoryDevice('SAQ-7K3M-9R2X', { status: 'claimed', aquariumId: 'tank', claimCode: 'do-not-retain' });
  expect(d.sensors?.reduce((n, sensor) => n + sensor.count, 0)).toBe(6);
  expect(JSON.stringify(d)).not.toContain('do-not-retain');
  const t = inventoryTelemetry(telemetry);
  expect(t).not.toHaveProperty('ph'); expect(t).not.toHaveProperty('tdsPpm');
  expect(inventoryStatus(d, t, true, telemetry.updatedAt!)).toBe('Online');
  expect(inventorySensorStatuses(d, t, true, telemetry.updatedAt!).find(sensor => sensor.type === 'ph')?.status).toBe('Reporting');
  expect(inventorySensorStatuses(d, t, false, telemetry.updatedAt!).every(sensor => sensor.status === 'Unknown')).toBe(true);
});
it('inventory uses the current aquarium owner instead of an old claimant', () => {
  const d = inventoryDevice('new-device', { status: 'claimed', aquariumId: 'tank', claimedBy: 'old' });
  expect(joinInventory([d], [{ id: 'tank', name: 'Tank', ownerId: 'new', ownerName: 'New owner' }], [])[0].ownerId).toBe('new');
});
it('mobile inventory policy and hardware metadata remain byte-identical to web', () => {
  for (const file of ['utils/deviceInventory.ts', 'config/deviceHardware.ts']) {
    expect(readFileSync(path.resolve(__dirname, '../src', file), 'utf8')).toBe(readFileSync(path.resolve(__dirname, '../../smart-aqua-pro-v1/src', file), 'utf8'));
  }
});
it('last view survives reload, separates account/org scopes and excludes actions and invite tokens', async () => {
  await AsyncStorage.clear();
  await saveView('user-a:org-a:caretaker', '/tank/tank-b/reports');
  expect(await readView('user-a:org-a:caretaker')).toBe('/tank/tank-b/reports');
  expect(await readView('user-b:org-a:caretaker')).toBeNull();
  expect(await readView('user-a:org-b:caretaker')).toBeNull();
  for (const route of ['/invite/secret', '/setup/id', '/accept-invite', '/tank/../admin', '/device-inventory', '/login']) expect(safeView(route)).toBeNull();
  expect(safeView('/tank/a', true)).toBeNull();
  expect(safeView('/device-inventory', true)).toBe('/device-inventory');
  await saveReportSelection('user:org:tank', 'report-b');
  expect(await readReportSelection('user:org:tank')).toBe('report-b');
});
