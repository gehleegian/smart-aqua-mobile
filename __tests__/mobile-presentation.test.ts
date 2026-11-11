import { alertDateKey, calendarDays, displayAlertDate, filterAlertsByDate, INITIAL_VISIBLE_ALERTS, shiftCalendarMonth } from '@/utils/alerts-presentation';
import { sensorValues } from '@/utils/sensor-presentation';
import type { Aquarium, DeviceTelemetry } from '@/types/domain';

const aquarium: Aquarium = { id: 'a', name: 'Tank', ownerId: 'u', ownerName: 'Owner', species: [], feeder: 'Inactive', light: 'Off', filter: 'Inactive' };
const format = (values: Partial<DeviceTelemetry>, tank = aquarium) => sensorValues(tank, { online: true, updatedAt: 1000, ...values });

describe('mobile alert date presentation', () => {
  it('starts with five alerts without changing the loaded collection', () => {
    expect(INITIAL_VISIBLE_ALERTS).toBe(5);
    const alerts = Array.from({ length: 12 }, (_, index) => ({ id: index, lastDetectedAt: Date.UTC(2026, 10, 9) }));
    expect(filterAlertsByDate(alerts, '')).toBe(alerts);
    expect(alerts.slice(0, INITIAL_VISIBLE_ALERTS)).toHaveLength(5);
    expect(alerts.slice(INITIAL_VISIBLE_ALERTS)).toHaveLength(7);
  });
  it('matches the web UTC+8 day boundary, not the phone timezone', () => {
    expect(alertDateKey(Date.UTC(2026, 10, 8, 15, 59, 59))).toBe('2026-11-08');
    expect(alertDateKey(Date.UTC(2026, 10, 8, 16))).toBe('2026-11-09');
  });
  it('filters last-seen dates and leaves source order and data unchanged', () => {
    const alerts = [{ id: 'old', lastDetectedAt: Date.UTC(2026, 10, 8, 15) }, { id: 'new', lastDetectedAt: Date.UTC(2026, 10, 8, 16) }];
    expect(filterAlertsByDate(alerts, '2026-11-09').map((item) => item.id)).toEqual(['new']);
    expect(filterAlertsByDate(alerts, '2026-11-10')).toEqual([]);
    expect(alerts.map((item) => item.id)).toEqual(['old', 'new']);
  });
  it('does not assign invalid timestamps to a calendar day', () => {
    for (const value of [NaN, Infinity, 0, -1, Number.MAX_VALUE]) expect(alertDateKey(value)).toBe('');
  });
  it('renders a six-week calendar with leap day and adjacent-month days', () => {
    const days = calendarDays('2028-02');
    expect(days).toHaveLength(42);
    expect(days[0]).toBe('2028-01-30');
    expect(days).toContain('2028-02-29');
    expect(days[41]).toBe('2028-03-11');
    expect(calendarDays('invalid')).toEqual([]);
  });
  it('navigates months across year boundaries and formats the chosen date', () => {
    expect(shiftCalendarMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftCalendarMonth('2026-01', -1)).toBe('2025-12');
    expect(displayAlertDate('2026-11-09')).toBe(new Date('2026-11-09T00:00:00Z').toLocaleDateString('en', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }));
  });
});

describe('mobile sensor formatting only', () => {
  it('does not create readings when telemetry is missing', () => {
    expect(sensorValues(aquarium, null)).toMatchObject({ temperature: '—', tds: '—', ph: '—', turbidity: 'Unavailable', power: 'Unavailable' });
  });
  it('shows plain ppm and reported turbidity categories without testing values or NTU', () => {
    const values = format({ tdsPpm: 314.2, turbidity: 0, turbidityState: 'Clear', temperatureC: 22.75, ph: 7.14 });
    expect(values).toMatchObject({ tds: '314 ppm', turbidity: 'Clear', temperature: '22.8 °C', ph: '7.14' });
    expect(format({ turbidityState: 'Cloudy', turbidity: 50 }).turbidity).toBe('Cloudy');
    expect(format({ turbidity: 5 }).turbidity).toBe('Unavailable');
    expect(values.turbidityDetail).toBe('Live telemetry');
    expect(format({ turbidityState: 'Clear', turbidityVoltage: 0.917 }).turbidityDetail).toBe('Live telemetry');
    expect(format({ turbidityState: 'Clear', turbidity: -1 }).turbidity).toBe('Sensor error');
  });
  it('honors validity flags instead of displaying invalid numbers', () => {
    expect(format({ temperatureC: 22, temperatureReadingValid: false, ph: 7, phReadingValid: false, tdsPpm: 60, tdsReadingValid: false, turbidityState: 'Clear', turbidityReadingValid: false })).toMatchObject({ temperature: 'Sensor error', ph: 'Sensor error', tds: 'Sensor error', turbidity: 'Sensor error' });
    expect(format({ temperatureC: 22, waterPresent: false }).temperature).toBe('Sensor error');
  });
  it('retains zero readings and does not suppress high, valid meter values', () => {
    expect(format({ tdsPpm: 0 }).tds).toBe('0 ppm');
    expect(format({ tdsPpm: 2000, tdsReadingValid: true }).tds).toBe('2000 ppm');
    expect(format({ ph: NaN, tdsPpm: Infinity })).toMatchObject({ ph: '—', tds: '—' });
  });
  it('uses the existing water-level validity contract and power status', () => {
    expect(format({ waterLevelPercent: 81.8, powerStatus: 'Power Interruption' })).toMatchObject({ waterLevel: '81.8%', power: 'Power Interruption' });
    expect(format({ waterLevelPercent: 81.8, waterLevelReadingValid: false }).waterLevel).toBe('--');
    expect(format({ waterLevelPercent: 81.8 }, { ...aquarium, deviceId: 'SAQ-7K3M-9R2X' }).waterLevel).toBe('81.8%');
    expect(format({ waterLevelPercent: 81.8, waterLevelTargetHeightCm: 6 }, { ...aquarium, deviceId: 'SAQ-7K3M-9R2X' }).waterLevel).toBe('--');
  });
});
