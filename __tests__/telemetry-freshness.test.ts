import { getDeviceTelemetryState, getFreshTelemetrySnapshot, setDeviceTelemetryClockOffsetMs } from '../src/utils/device-telemetry';
import { getTelemetryFreshness } from '../src/utils/monitoringAssessmentCore';
import { getTelemetryDisplay } from '../src/utils/monitoring-assessment';

const now = 1794000000000;
const reading = { temperatureC: 25, waterLevelPercent: 80, online: true, updatedAt: now };

afterEach(() => setDeviceTelemetryClockOffsetMs(0));

test('small server-clock differences do not blank current readings', () => {
  for (const aheadMs of [1, 3, 8, 1000]) {
    const telemetry = Object.freeze({ ...reading, updatedAt: now + aheadMs });
    for (const tick of [now, now + 1000, now + 5000]) {
      expect(getDeviceTelemetryState(telemetry, tick)).toBe('live');
      expect(getFreshTelemetrySnapshot(telemetry, tick)?.temperatureC).toBe(25);
      expect(getTelemetryDisplay(telemetry, null, tick)).toMatchObject({ state: 'live', source: 'live', isLastKnown: false, telemetry });
    }
    expect(telemetry.updatedAt).toBe(now + aheadMs);
  }
});

test('clock correction retains the exact offline boundary and explicit disconnects', () => {
  setDeviceTelemetryClockOffsetMs(-8);
  expect(getDeviceTelemetryState(reading, now)).toBe('live');
  expect(getDeviceTelemetryState({ ...reading, updatedAt: now - 60_008 }, now)).toBe('live');
  expect(getDeviceTelemetryState({ ...reading, updatedAt: now - 60_009 }, now)).toBe('offline');
  expect(getDeviceTelemetryState({ ...reading, online: false }, now)).toBe('offline');
});

test('far-future/malformed timestamps stay unavailable; trusted server checks stay strict', () => {
  for (const updatedAt of [now + 1001, now + 60_000, NaN, Infinity, 1000]) {
    expect(getDeviceTelemetryState({ ...reading, updatedAt }, now)).toBe('unavailable');
    expect(getFreshTelemetrySnapshot({ ...reading, updatedAt }, now)).toBeNull();
  }
  expect(getDeviceTelemetryState(null, now)).toBe('unavailable');
  expect(getTelemetryFreshness({ ...reading, updatedAt: now + 1 }, now)).toBe('unavailable');
});
