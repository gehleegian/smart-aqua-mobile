import { deviceProfileSettings, hasSavedSchedule, prepareAutomationSettings } from '@/utils/aquarium-control';
import { assessAquarium, emptyRuleConfig, readAquariumEngineState } from '@/utils/condition-assessment';
import { getDeviceCommandStatus } from '@/utils/device-telemetry';

const schedule = { enabled: true, feedingTimes: ['08:00', '17:30'], lightOnTime: '06:00', lightOffTime: '20:00', filtrationStartTime: '07:00', filtrationRuntimeHours: 8 };

describe('schedules', () => {
  it('applies the web rule of 30-minute feeding gaps', () => {
    expect(prepareAutomationSettings({ ...schedule, feedingTimes: ['08:00', '08:20'] }).error).toMatch(/less than 30 minutes apart/);
    expect(prepareAutomationSettings({ ...schedule, feedingTimes: ['08:00', '08:30'] }).settings).not.toBeNull();
  });
  it('rejects runtime outside 1–24 h, bad times and light on = off', () => {
    expect(prepareAutomationSettings({ ...schedule, filtrationRuntimeHours: 25 }).settings).toBeNull();
    expect(prepareAutomationSettings({ ...schedule, lightOffTime: '6:00' }).settings).toBeNull();
    expect(prepareAutomationSettings({ ...schedule, lightOffTime: '06:00' }).settings).toBeNull();
  });
  it('never sends the default times as an enabled schedule for a tank without one', () => {
    expect(hasSavedSchedule({})).toBe(false);
    expect(deviceProfileSettings({}).enabled).toBe(false);
    expect(deviceProfileSettings({ automationSettings: schedule })).toEqual(schedule);
  });
});

describe('command status', () => {
  const command = { commandId: 'c1', requestedAt: 1000 };
  it('goes pending → done/failed from the ack, or no response after 30 s', () => {
    expect(getDeviceCommandStatus(command, null, 2000)).toBe('pending');
    expect(getDeviceCommandStatus(command, { commandId: 'c1', status: 'done' }, 2000)).toBe('done');
    expect(getDeviceCommandStatus(command, { commandId: 'c1', status: 'failed' }, 2000)).toBe('failed');
    expect(getDeviceCommandStatus(command, { commandId: 'old', status: 'done' }, 40_000)).toBe('no_response');
    expect(getDeviceCommandStatus(null, null, 0)).toBe('none');
  });
});

describe('condition source', () => {
  const now = 1_792_627_200_000;
  const summary = { overall: 'warning', perParameter: [], faults: [], matchedRules: [], draft: true, evaluatedAt: now - 1000 };
  const engineState = readAquariumEngineState({ condition: summary });
  const reading = { temperatureC: 22, waterLevelPercent: 90, updatedAt: now, online: true };

  it('shows the fresh server condition summary first', () => {
    const result = assessAquarium({ aquarium: {}, reading, source: 'live', now, ruleConfig: emptyRuleConfig, engineState });
    expect(result.origin).toBe('server');
    expect(result.overallSeverity).toBe('warning');
  });
  it('is unavailable (not normal) when rules have not loaded and there is no server summary', () => {
    const result = assessAquarium({ aquarium: {}, reading, source: 'live', now, ruleConfig: emptyRuleConfig, engineState: null });
    expect(result.overallSeverity).toBe('unavailable');
    expect(result.recommendations).toHaveLength(0);
  });
  it('never classifies without a reading', () => {
    const result = assessAquarium({ aquarium: {}, reading: null, source: 'live', now, ruleConfig: emptyRuleConfig, engineState });
    expect(result.overallSeverity).toBe('unavailable');
  });
});
