import type { Aquarium, DeviceTelemetry } from '@/types/domain';
import { resolveWaterLevel } from './waterLevelProfile';
import { evaluateTelemetryValidity, formatWaterLevel } from './monitoringAssessmentCore';

function reading(value: number | undefined, suffix = '', decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(decimals)}${suffix}` : '—';
}

/** Formatting only: honor existing validity flags; never classify water or invent NTU. */
export function sensorValues(aquarium: Aquarium, telemetry: DeviceTelemetry | null | undefined) {
  const turbidityValid = evaluateTelemetryValidity((telemetry ?? {}) as Record<string, unknown>).turbidity.status !== 'invalid';
  return {
    temperature: telemetry?.temperatureReadingValid === false || telemetry?.waterPresent === false ? 'Sensor error' : reading(telemetry?.temperatureC, ' °C'),
    waterLevel: telemetry ? formatWaterLevel(telemetry.waterLevelPercent, resolveWaterLevel(aquarium, telemetry).valid) : '—',
    tds: telemetry?.tdsReadingValid === false ? 'Sensor error' : reading(telemetry?.tdsPpm, ' ppm', 0),
    ph: telemetry?.phReadingValid === false ? 'Sensor error' : reading(telemetry?.ph, '', 2),
    turbidity: !turbidityValid ? 'Sensor error' : telemetry?.turbidityState === 'Clear' || telemetry?.turbidityState === 'Cloudy' || telemetry?.turbidityState === 'Unknown' ? telemetry.turbidityState : 'Unavailable',
    turbidityDetail: !turbidityValid ? 'Invalid turbidity reading' : telemetry?.turbidityState === 'Unknown' ? 'Turbidity classification unavailable' : 'Live telemetry',
    power: telemetry?.powerStatus || 'Unavailable',
  };
}
