import type { Aquarium, AquariumConditionAssessment, DeviceTelemetry, SimulationScenario } from '@/types/domain';
import { assessAquariumCondition, getTelemetryFreshness } from './monitoringAssessmentCore.ts';
import { resolveWaterLevel } from './waterLevelProfile.ts';

export function getTelemetryDisplay(
  telemetry: DeviceTelemetry | null | undefined,
  simulated: DeviceTelemetry | null,
  now = Date.now()
) {
  const state = simulated ? 'live' as const : getTelemetryFreshness(telemetry, now);
  return {
    state,
    isLastKnown: !simulated && state === 'offline',
    telemetry: simulated ?? (state === 'unavailable' ? null : telemetry),
    source: simulated ? 'simulated' as const : state === 'live' ? 'live' as const : 'unavailable' as const,
  };
}

export function createSimulatedTelemetry(
  aquarium: Aquarium,
  scenario: SimulationScenario,
  now = Date.now()
): DeviceTelemetry {
  const minTemp = aquarium.minTemp ?? 20;
  const maxTemp = aquarium.maxTemp ?? 24;
  const minPh = aquarium.minPh ?? 6.5;
  const maxPh = aquarium.maxPh ?? 7.5;
  const minLevel = aquarium.minLevel ?? 70;
  const minQuality = aquarium.minQuality ?? 80;
  const normal: DeviceTelemetry = {
    temperatureC: (minTemp + maxTemp) / 2,
    temperatureReadingValid: true,
    waterLevelPercent: Math.min(100, Math.max(minLevel + 15, 85)),
    waterPresent: true,
    tdsPpm: 220,
    tdsPercent: Math.min(100, Math.max(minQuality + 10, 90)),
    tdsReadingValid: true,
    ph: (minPh + maxPh) / 2,
    turbidity: 2,
    filterState: aquarium.hasFiltrationSystem === false ? undefined : 'Active',
    equipmentStatus: 'Normal',
    powerStatus: 'Online',
    online: true,
    updatedAt: now,
  };

  if (scenario === 'normal') return normal;
  if (scenario === 'warning') {
    return {
      ...normal,
      temperatureC: maxTemp + 0.8,
      waterLevelPercent: Math.max(0, minLevel - 5),
      tdsPercent: Math.max(0, minQuality - 5),
      ph: Math.min(14, maxPh + 0.2),
      turbidity: 7,
      filterState: aquarium.hasFiltrationSystem === false ? undefined : 'Inactive',
      equipmentStatus: 'Warning',
    };
  }
  return {
    ...normal,
    temperatureC: maxTemp + 3,
    waterLevelPercent: Math.max(0, minLevel - 15),
    tdsPercent: Math.max(0, minQuality - 15),
    ph: Math.min(14, maxPh + 0.8),
    turbidity: 12,
    filterState: aquarium.hasFiltrationSystem === false ? undefined : 'Inactive',
    equipmentStatus: 'Fault',
    powerStatus: 'Power Interruption',
  };
}


export function assessTelemetry(
  aquarium: Aquarium,
  telemetry: DeviceTelemetry | null | undefined,
  source: AquariumConditionAssessment['source'],
  now = Date.now()
): AquariumConditionAssessment {
  // The same 30-second freshness policy used by the web snapshot adapter.
  const fresh = getTelemetryFreshness(telemetry, now) === 'live';
  const validRequiredFields = telemetry &&
    typeof telemetry.temperatureC === 'number' && Number.isFinite(telemetry.temperatureC) &&
    (telemetry.waterLevelReadingValid === false ||
      (typeof telemetry.waterLevelPercent === 'number' && Number.isFinite(telemetry.waterLevelPercent)));
  const level = resolveWaterLevel(aquarium, telemetry ?? {});
  const available = source !== 'unavailable' && validRequiredFields && (source === 'simulated' || fresh);
  return assessAquariumCondition({
    profile: aquarium,
    source: available ? source : 'unavailable',
    assessedAt: now,
    telemetry: available && telemetry ? {
      temperatureC: telemetry.temperatureC ?? null,
      temperatureValid: telemetry.temperatureReadingValid !== false && telemetry.waterPresent !== false,
      waterLevelPercent: telemetry.waterLevelPercent ?? null,
      // Water absence is a level observation, not an invalid level measurement.
      waterLevelValid: level.valid,
      tdsPpm: telemetry.tdsReadingValid === false ? null : telemetry.tdsPpm ?? null,
      tdsPurityPercent: telemetry.tdsPercent ?? null,
      tdsValid: telemetry.tdsReadingValid !== false,
      ph: telemetry.ph ?? null,
      phValid: true,
      turbidity: telemetry.turbidity ?? null,
      turbidityValid: true,
      filterState: telemetry.filterState,
      equipmentStatus: telemetry.equipmentStatus,
      powerStatus: telemetry.powerStatus,
    } : null,
  });
}
