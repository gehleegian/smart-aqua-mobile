import type { DeviceTelemetry } from '../types/domain';
import { readTelemetryNumber, normalizeDevicePowerStatus } from './monitoringAssessmentCore.ts';

export function mapTelemetry(value: unknown): DeviceTelemetry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const telemetry: DeviceTelemetry = {
    temperatureC: readTelemetryNumber(data.temperatureC),
    temperatureReadingValid:
      typeof data.temperatureReadingValid === 'boolean'
        ? data.temperatureReadingValid
        : undefined,
    waterLevelPercent: readTelemetryNumber(data.waterLevelPercent),
    waterLevelReadingValid: typeof data.waterLevelReadingValid === 'boolean' ? data.waterLevelReadingValid : undefined,
    waterLevelTargetHeightCm: readTelemetryNumber(data.waterLevelTargetHeightCm),
    waterPresent: typeof data.waterPresent === 'boolean' ? data.waterPresent : undefined,
    tdsPpm: readTelemetryNumber(data.tdsPpm),
    tdsPercent: readTelemetryNumber(data.tdsPercent ?? data.waterQualityPercent),
    tdsReadingValid: typeof data.tdsReadingValid === 'boolean' ? data.tdsReadingValid : undefined,
    ph: readTelemetryNumber(data.ph),
    turbidity: readTelemetryNumber(data.turbidity),
    turbidityState: data.turbidityState === 'Clear' || data.turbidityState === 'Cloudy' || data.turbidityState === 'Unknown'
      ? data.turbidityState : undefined,
    lightState: data.lightState === 'On' || data.lightState === 'Off' ? data.lightState : undefined,
    filterState:
      data.filterState === 'Active' || data.filterState === 'Inactive'
        ? data.filterState
        : undefined,
    equipmentStatus:
      data.equipmentStatus === 'Normal' ||
      data.equipmentStatus === 'Warning' ||
      data.equipmentStatus === 'Fault' ||
      data.equipmentStatus === 'Unknown'
        ? data.equipmentStatus
        : undefined,
    powerStatus: normalizeDevicePowerStatus(data.powerStatus),
    online: typeof data.online === 'boolean' ? data.online : undefined,
    updatedAt: readTelemetryNumber(data.updatedAt),
  };

  return telemetry;
}
