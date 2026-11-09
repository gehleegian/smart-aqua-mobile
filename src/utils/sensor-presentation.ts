import type { Aquarium, DeviceTelemetry } from '@/types/domain';
import { resolveWaterLevel } from './waterLevelProfile';
import { formatWaterLevel } from './monitoringAssessmentCore';

function reading(value: number | undefined, suffix = '', decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(decimals)}${suffix}` : '—';
}

/** Formatting only: honor existing validity flags; never classify water or invent NTU. */
export function sensorValues(aquarium: Aquarium, telemetry: DeviceTelemetry | null | undefined) {
  return {
    temperature: telemetry?.temperatureReadingValid === false || telemetry?.waterPresent === false ? 'Sensor error' : reading(telemetry?.temperatureC, ' °C'),
    waterLevel: telemetry ? formatWaterLevel(telemetry.waterLevelPercent, resolveWaterLevel(aquarium, telemetry).valid) : '—',
    tds: telemetry?.tdsReadingValid === false ? 'Sensor error' : reading(telemetry?.tdsPpm, ' ppm', 0),
    ph: telemetry?.phReadingValid === false ? 'Sensor error' : reading(telemetry?.ph, '', 2),
    turbidity: telemetry?.turbidityReadingValid === false ? 'Sensor error' : telemetry?.turbidityState === 'Clear' || telemetry?.turbidityState === 'Cloudy' ? telemetry.turbidityState : 'Unavailable',
    power: telemetry?.powerStatus || 'Unavailable',
  };
}
