import {
  mapAlertRecord,
  mapRecommendation,
  resetsCleaningCycle,
  suggestedMaintenanceType,
} from '@/services/monitoring-service';
import { dateKeysBetween, manilaDateKey, mapHistoryRow } from '@/services/history-reports-service';
import { readPrefs } from '@/services/notification-prefs-service';
import { buildSegments } from '@/utils/chart-segments';
import { parseLocalDateTime } from '@/utils/local-date-time';

describe('recommendations and maintenance', () => {
  it('maps a rules-engine recommendation and defaults unknown values safely', () => {
    const rec = mapRecommendation('r1', { aquariumId: 'a', ruleId: 'temp_high_warning', severity: 'bogus', status: 'weird', action: 'Check the heater', basis: 'B', preCheck: 'P' });
    expect(rec).toMatchObject({ id: 'r1', severity: 'warning', status: 'pending', ruleStatus: 'draft', title: 'temp_high_warning' });
  });
  it('suggests the same maintenance type as the web form', () => {
    expect(suggestedMaintenanceType({ ruleId: 'cleaning_due', parameter: 'maintenance', action: '' })).toBe('tank_cleaning');
    expect(suggestedMaintenanceType({ ruleId: 'filter_inactive', parameter: 'filter', action: '' })).toBe('filter_clean');
    expect(suggestedMaintenanceType({ ruleId: 'power_x', parameter: 'power', action: '' })).toBe('equipment_check');
    expect(suggestedMaintenanceType({ ruleId: 'tds_high', parameter: 'tdsPpm', action: 'Do a partial water change' })).toBe('water_change');
    expect(suggestedMaintenanceType(null)).toBe('water_change');
  });
  it('resets the cleaning cycle for a tank cleaning or a water change of 25% or more', () => {
    expect(resetsCleaningCycle('tank_cleaning', 0)).toBe(true);
    expect(resetsCleaningCycle('water_change', 25)).toBe(true);
    expect(resetsCleaningCycle('water_change', 24)).toBe(false);
    expect(resetsCleaningCycle('filter_clean', 100)).toBe(false);
  });
  it('parses the maintenance time and rejects impossible dates', () => {
    expect(parseLocalDateTime('2026-11-07 09:30')).toBe(new Date(2026, 10, 7, 9, 30).getTime());
    expect(parseLocalDateTime('2026-02-30 09:30')).toBeNull();
    expect(parseLocalDateTime('yesterday')).toBeNull();
  });
});

describe('alerts', () => {
  it('maps alert_records with occurrences, last seen, the linked recommendation and sensor faults', () => {
    const alert = mapAlertRecord('x', {
      aquarium_id: 'a', severity: 'critical', parameter: 'ph', type: 'pH high', message: 'pH 8.6',
      triggered_at: { toMillis: () => 1000 }, lastSeenAt: 5000, occurrences: 3, recommendationId: 'r1',
      dedupKey: 'a:sensor_fault:ph', isRead: false,
    });
    expect(alert).toMatchObject({ severity: 'critical', occurrences: 3, lastDetectedAt: 5000, firstDetectedAt: 1000, recommendationId: 'r1', sensorFault: true, resolvedAt: null });
  });
});

describe('history', () => {
  it('uses Asia/Manila calendar days for sensor_readings.dateKey', () => {
    expect(manilaDateKey(Date.UTC(2026, 10, 6, 16, 30))).toBe('2026-11-07');
    expect(dateKeysBetween(Date.UTC(2026, 10, 6, 15), Date.UTC(2026, 10, 7, 17))).toEqual(['2026-11-06', '2026-11-07', '2026-11-08']);
  });
  it('keeps invalid readings as gaps instead of numbers', () => {
    expect(mapHistoryRow({ recordedAtEpoch: 1, temperatureC: 0, temperatureReadingValid: false, ph: 7, tdsPpm: 200, tdsReadingValid: false })).toEqual({
      recordedAtEpoch: 1, temperatureC: null, ph: 7, tdsPpm: null, turbidity: null, waterLevelPercent: null,
    });
    expect(mapHistoryRow({ temperatureC: 22 })).toBeNull();
  });
  it('splits chart lines at missing values and long gaps', () => {
    const segments = buildSegments([{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }, { x: 3, y: 4 }, { x: 100, y: 5 }], 10);
    expect(segments.map((segment) => segment.length)).toEqual([2, 1, 1]);
  });
});

describe('notification preferences', () => {
  it('reads the same defaults as the web', () => {
    expect(readPrefs(undefined)).toEqual({ minSeverity: 'warning', mutedAquariumIds: [], deviceAlerts: true, cleaningReminders: true });
    expect(readPrefs({ minSeverity: 'critical', mutedAquariumIds: ['a', 3], deviceAlerts: false })).toEqual({ minSeverity: 'critical', mutedAquariumIds: ['a'], deviceAlerts: false, cleaningReminders: true });
  });
});
