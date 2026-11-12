import { deviceProfileSettings, hasSavedSchedule, prepareAutomationSettings } from '@/utils/aquarium-control';
import { assessAquarium, emptyRuleConfig, readAquariumEngineState, getEffectiveThresholds } from '@/utils/condition-assessment';
import { assessmentConfigurationKey } from '@/utils/monitoringAssessmentCore';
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

  it('does not trust legacy summaries before settings are loaded and verified', () => {
    const result = assessAquarium({ aquarium: {}, reading, source: 'live', now, ruleConfig: emptyRuleConfig, engineState });
    expect(result.origin).toBe('none');
    expect(result.overallSeverity).toBe('unavailable');
  });
  it('uses matching server settings but rejects a summary after user limit edits', () => {
    const config = { ...emptyRuleConfig, loaded: true };
    const aquarium = { minTemp: 20, maxTemp: 28, minLevel: 70 };
    const configurationKey = assessmentConfigurationKey(getEffectiveThresholds(aquarium, config)!, config.rules);
    const matched = readAquariumEngineState({ condition: { ...summary, configurationKey } });
    const options = { aquarium, reading, source: 'live' as const, now, ruleConfig: config, engineState: matched };
    expect(assessAquarium(options).origin).toBe('server');
    expect(assessAquarium({ ...options, aquarium: { ...aquarium, maxTemp: 21 } }).origin).toBe('client');
    expect(assessAquarium({ ...options, aquarium: { ...aquarium, maxTemp: 21 } }).overallSeverity).toBe('warning');
  });
  it('classifies saved limits without approved recommendation rules or fabricated actions', () => {
    const config = { ...emptyRuleConfig, loaded: true };
    const result = assessAquarium({ aquarium: { minTemp: 20, maxTemp: 28, minLevel: 70 },
      reading: { ...reading, temperatureC: 29 }, source: 'live', now, ruleConfig: config });
    expect(result.overallSeverity).toBe('warning');
    expect(result.recommendations).toEqual([]);
    expect(result.matchedRules).toEqual([]);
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
