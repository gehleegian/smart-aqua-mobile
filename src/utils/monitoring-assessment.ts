import type { Aquarium, AquariumConditionAssessment, DeviceTelemetry } from '@/types/domain';
import {
  assessAquarium,
  type AquariumEngineState,
  type RuleConfigSnapshot,
} from './condition-assessment.ts';
import { getDeviceTelemetryState, getFreshTelemetrySnapshot } from './device-telemetry.ts';

/**
 * What the tank screen shows: current readings, retained last-known readings
 * (device offline / stale), or nothing. No telemetry is ever generated here.
 */
export function getTelemetryDisplay(
  telemetry: DeviceTelemetry | null | undefined,
  simulated: DeviceTelemetry | null,
  now = Date.now()
) {
  const state = simulated ? 'live' as const : getDeviceTelemetryState(telemetry, now);
  return {
    state,
    isLastKnown: !simulated && state === 'offline',
    telemetry: simulated ?? (state === 'unavailable' ? null : telemetry ?? null),
    source: simulated ? 'simulated' as const : state === 'live' ? 'live' as const : 'unavailable' as const,
  };
}

/**
 * Same path as the web Monitoring controller: freshness gate, then
 * assessAquarium() (server `condition` summary first, client engine fallback)
 * with the rules and thresholds loaded from Firestore.
 */
export function assessTelemetry(
  aquarium: Aquarium,
  telemetry: DeviceTelemetry | null | undefined,
  source: AquariumConditionAssessment['source'],
  now = Date.now(),
  ruleConfig: RuleConfigSnapshot | null = null,
  engineState: AquariumEngineState | null = null
): AquariumConditionAssessment {
  const snapshot = source === 'unavailable' ? null : getFreshTelemetrySnapshot(telemetry, now, aquarium);
  return assessAquarium({
    aquarium: aquarium as unknown as Record<string, unknown>,
    reading: snapshot && telemetry ? telemetry as unknown as Record<string, unknown> : null,
    source: snapshot ? source : 'unavailable',
    now,
    ruleConfig,
    engineState,
  });
}
