// Mobile port of the web app's src/utils/deviceTelemetryParser.ts
// (normalizeTelemetry). It must produce the same object for the same RTDB
// value; the web repo's parity tests compare the two.
import type { DeviceTelemetry } from '../types/domain';
import { readTelemetryNumber, readTurbidityVoltage, normalizeDevicePowerStatus } from './monitoringAssessmentCore.ts';

export function mapTelemetry(value: unknown): DeviceTelemetry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const temperatureC = readTelemetryNumber(data.temperatureC);
  const waterLevelPercent = readTelemetryNumber(data.waterLevelPercent);
  const tdsPpm = readTelemetryNumber(data.tdsPpm);
  const tdsPercent = readTelemetryNumber(data.tdsPercent ?? data.waterQualityPercent);
  const turbidity = readTelemetryNumber(data.turbidity);
  const ammoniaPpm = readTelemetryNumber(data.ammoniaPpm);
  const updatedAt = readTelemetryNumber(data.updatedAt);
  const hasTdsPercent = tdsPercent !== undefined;

  // Missing required fields mean "no usable reading", never an abnormal condition.
  if ((temperatureC === undefined && data.temperatureReadingValid !== false) ||
      (waterLevelPercent === undefined && data.waterLevelReadingValid !== false) || updatedAt === undefined) return null;

  return {
    temperatureC,
    temperatureReadingValid:
      typeof data.temperatureReadingValid === 'boolean' ? data.temperatureReadingValid : undefined,
    waterLevelPercent,
    waterLevelReadingValid: typeof data.waterLevelReadingValid === 'boolean' ? data.waterLevelReadingValid : undefined,
    waterLevelTargetHeightCm: readTelemetryNumber(data.waterLevelTargetHeightCm),
    waterPresent: typeof data.waterPresent === 'boolean' ? data.waterPresent : true,
    tdsPpm,
    tdsPercent,
    tdsReadingValid: typeof data.tdsReadingValid === 'boolean' ? data.tdsReadingValid : hasTdsPercent,
    turbidity,
    turbidityVoltage: readTurbidityVoltage(data.turbidityVoltage),
    turbidityReadingValid:
      data.turbidity != null && turbidity === undefined ? false :
        typeof data.turbidityReadingValid === 'boolean' ? data.turbidityReadingValid : undefined,
    turbidityState: data.turbidityState === 'Clear' || data.turbidityState === 'Cloudy' || data.turbidityState === 'Unknown'
      ? data.turbidityState : undefined,
    ammoniaPpm,
    lightState: data.lightState === 'On' || data.lightState === 'Off' ? data.lightState : undefined,
    filterState: data.filterState === 'Active' || data.filterState === 'Inactive' ? data.filterState : undefined,
    equipmentStatus:
      data.equipmentStatus === 'Normal' || data.equipmentStatus === 'Warning' ||
      data.equipmentStatus === 'Fault' || data.equipmentStatus === 'Unknown'
        ? data.equipmentStatus
        : undefined,
    powerStatus: normalizeDevicePowerStatus(data.powerStatus),
    ...(typeof data.mainsPresent === 'boolean' ? { mainsPresent: data.mainsPresent } : {}),
    ph: readTelemetryNumber(data.ph),
    phReadingValid: typeof data.phReadingValid === 'boolean' ? data.phReadingValid : undefined,
    updatedAt,
    online: typeof data.online === 'boolean' ? data.online : true,
  };
}
