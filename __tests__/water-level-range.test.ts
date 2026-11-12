import { resolveWaterLevel, getWaterLevelControl } from '../src/utils/waterLevelProfile';

test('fixed-calibration water level is independent of saved dimensions and litres on either device', () => {
  for (const deviceId of ['SAQ-7K3M-9R2X', 'SAQ-TEST-0002']) {
    const tank = { deviceId, tankLengthCm: 60.96, tankWidthCm: 25.4, tankHeightCm: 24.13, workingWaterVolumeLiters: 19.9 };
    expect(getWaterLevelControl(tank)).toBeNull();
    const reading = { waterLevelPercent: 72.1, waterLevelReadingValid: true };
    expect(resolveWaterLevel(tank, reading).valid).toBe(true);
    expect(resolveWaterLevel(tank, reading).message).toBe('Live telemetry');
    expect(resolveWaterLevel(tank, { ...reading, waterLevelPercent: undefined, waterLevelReadingValid: false }).valid).toBe(false);
    expect(resolveWaterLevel({ deviceId }, reading).valid).toBe(true);
    expect(resolveWaterLevel({ ...tank, workingWaterVolumeLiters: 1 }, reading).valid).toBe(true);
    expect(resolveWaterLevel(tank, { ...reading, waterLevelTargetHeightCm: 12.85 }).valid).toBe(false);
  }
});
