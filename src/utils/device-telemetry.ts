// Port of the freshness/snapshot helpers in the web app's src/types/device.ts.
// Both apps delegate the policy itself (stale window, validity, power) to the
// shared monitoringAssessmentCore.ts, so the two clients cannot drift apart.
import type { DeviceTelemetry } from '../types/domain';
import { resolveWaterLevel, withWaterLevelProfile, type LevelProfileInput } from './waterLevelProfile.ts';
import {
  derivePowerStatus,
  evaluateTelemetryValidity,
  getCommandStatus,
  getTelemetryFreshness,
  readTurbidityVoltage,
  TELEMETRY_EPOCH_FLOOR,
  TELEMETRY_STALE_MS,
  type CommandStatus,
} from './monitoringAssessmentCore.ts';

export type DeviceTelemetryState = 'live' | 'offline' | 'unavailable';
export const DEVICE_TELEMETRY_STALE_MS = TELEMETRY_STALE_MS;

let deviceTelemetryClockOffsetMs = 0;

/** Server clock correction (RTDB `.info/serverTimeOffset`). */
export function setDeviceTelemetryClockOffsetMs(offsetMs: number) {
  if (Number.isFinite(offsetMs)) deviceTelemetryClockOffsetMs = offsetMs;
}

export function getDeviceTelemetryState(
  telemetry: DeviceTelemetry | null | undefined,
  now = Date.now()
): DeviceTelemetryState {
  return getTelemetryFreshness(telemetry, now + deviceTelemetryClockOffsetMs, { allowClockSkew: true });
}

export function hasFreshDeviceTelemetry(telemetry: DeviceTelemetry | null | undefined, now = Date.now()) {
  return getDeviceTelemetryState(telemetry, now) === 'live';
}

export function getDeviceTelemetryUpdatedAt(telemetry: DeviceTelemetry | null | undefined): number | null {
  if (!telemetry || typeof telemetry.updatedAt !== 'number' || !Number.isFinite(telemetry.updatedAt)) return null;
  return telemetry.updatedAt >= TELEMETRY_EPOCH_FLOOR ? telemetry.updatedAt : null;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Same gate as the web: fresh, with numeric readings or explicit sensor faults. */
export function getFreshTelemetrySnapshot(telemetry: DeviceTelemetry | null | undefined, now = Date.now(), profile?: LevelProfileInput) {
  if (getDeviceTelemetryState(telemetry, now) !== 'live' || !telemetry) return null;
  if ((telemetry.temperatureReadingValid !== false && !finite(telemetry.temperatureC)) ||
      (telemetry.waterLevelReadingValid !== false && !finite(telemetry.waterLevelPercent))) return null;

  const raw = telemetry as unknown as Record<string, unknown>;
  const level = resolveWaterLevel(profile, telemetry);
  const validity = evaluateTelemetryValidity(withWaterLevelProfile(profile, raw));
  const levelValid = level.valid && validity.waterLevel.status === 'valid';
  const tdsValid = validity.tds.status === 'valid' && telemetry.tdsReadingValid !== false;
  const purity = finite(telemetry.tdsPercent) ? telemetry.tdsPercent : null;
  const tdsPercent = tdsValid && purity !== null && purity >= 0 && purity <= 100 ? purity : null;
  const phValid = validity.ph.status === 'valid';
  const turbidityValid = validity.turbidity.status === 'valid' && typeof telemetry.turbidity === 'number' && Number.isFinite(telemetry.turbidity);
  const powerStatus = derivePowerStatus(raw);

  return {
    temperatureC: validity.temperature.status === 'valid' ? telemetry.temperatureC! : NaN,
    waterLevelPercent: levelValid ? telemetry.waterLevelPercent! : NaN,
    hasFreshWaterLevelTelemetry: levelValid,
    waterLevelMessage: !level.valid ? level.message : validity.waterLevel.reason || level.message,
    waterPresent: telemetry.waterPresent !== false,
    hasFreshTemperatureTelemetry: validity.temperature.status === 'valid',
    tdsPpm: tdsValid && finite(telemetry.tdsPpm) ? telemetry.tdsPpm : null,
    tdsPercent,
    hasFreshPurityTelemetry: tdsPercent !== null,
    ph: phValid ? telemetry.ph! : null,
    hasFreshPhTelemetry: phValid,
    turbidity: turbidityValid ? telemetry.turbidity! : null,
    hasFreshTurbidityTelemetry: turbidityValid,
    turbidityVoltage: readTurbidityVoltage(telemetry.turbidityVoltage),
    turbidityState: telemetry.turbidityState === 'Clear' || telemetry.turbidityState === 'Cloudy' || telemetry.turbidityState === 'Unknown'
      ? telemetry.turbidityState : undefined,
    powerStatus,
    hasFreshPowerTelemetry: Boolean(powerStatus),
    validity,
    filterState: telemetry.filterState,
    equipmentStatus: telemetry.equipmentStatus,
  };
}

export type { CommandStatus };

/** pending → done / failed / no_response, from commands/latest and commandAck/latest. */
export function getDeviceCommandStatus(
  latestCommand: { commandId?: string; requestedAt?: number } | null | undefined,
  latestAck: { commandId?: string; status?: string; executedAt?: number; error?: string } | null | undefined,
  now = Date.now()
): CommandStatus {
  return getCommandStatus(latestCommand, latestAck, now);
}

export function getCommandStatusText(status: CommandStatus) {
  switch (status) {
    case 'pending': return 'Waiting for device';
    case 'done': return 'Done';
    case 'failed': return 'Failed';
    case 'no_response': return 'No response';
    default: return '';
  }
}

/** Same text as the web: live firmware does not acknowledge commands yet, so "No response" is expected, not an error. */
export const NO_RESPONSE_EXPLANATION =
  'The device did not confirm this command within 30 seconds. The current firmware does not send confirmations yet, so this is expected until the firmware update; it does not mean the command failed.';
