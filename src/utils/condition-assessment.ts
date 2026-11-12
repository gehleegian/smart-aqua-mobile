// Mobile port of the web app's src/utils/conditionAssessment.ts. Pure: the
// thresholds and IF-THEN rules come from Firestore (`species`, `rules`) via
// rule-config-service.ts and are evaluated by the shared core. Nothing here
// defines a threshold or a recommendation.
import {
  CONDITION_SUMMARY_MAX_AGE_MS,
  assessmentConfigurationKey,
  computeBioload,
  evaluateAquarium,
  resolveLiveAquariumThresholds,
  resolveThresholds,
  selectSpeciesConfig,
  toConditionAssessment,
  BIOLOAD_LEVELS,
  type AquariumConditionAssessment,
  type BioloadLevel,
  type CleaningSummary,
  type ConditionSummary,
  type EffectiveThresholds,
  type EngineResult,
  type RuleConfig,
  type SpeciesConfig,
  type TelemetrySource,
} from './monitoringAssessmentCore.ts';
import { withWaterLevelProfile, waterLevelSummaryMatches } from './waterLevelProfile.ts';

export type RuleConfigSnapshot = {
  speciesById: Record<string, SpeciesConfig>;
  rules: RuleConfig[];
  /** Both collections have loaded at least once. */
  loaded: boolean;
  error: string;
};

export const emptyRuleConfig: RuleConfigSnapshot = { speciesById: {}, rules: [], loaded: false, error: '' };

export type AquariumEngineState = {
  condition: ConditionSummary | null;
  cleaning: CleaningSummary | null;
  bioloadLevel: BioloadLevel | null;
};

export const emptyAquariumEngineState: AquariumEngineState = { condition: null, cleaning: null, bioloadLevel: null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Reads the server-written `condition`, `cleaning` and `bioloadLevel` from an aquarium doc. */
export function readAquariumEngineState(data: Record<string, unknown> | undefined): AquariumEngineState {
  const condition = isRecord(data?.condition) && Array.isArray(data.condition.perParameter) &&
    typeof data.condition.evaluatedAt === 'number'
    ? { matchedRules: [], faults: [], ...data.condition } as unknown as ConditionSummary
    : null;
  const cleaning = isRecord(data?.cleaning) && typeof data.cleaning.evaluatedAt === 'number'
    ? data.cleaning as CleaningSummary
    : null;
  const bioloadLevel = BIOLOAD_LEVELS.includes(data?.bioloadLevel as BioloadLevel) ? data!.bioloadLevel as BioloadLevel : null;
  return { condition, cleaning, bioloadLevel };
}

type AquariumLike = {
  species?: unknown;
  speciesId?: unknown;
  hasFiltrationSystem?: boolean;
  fishCount?: number;
  fishWeightsG?: number[];
  workingWaterVolumeLiters?: number;
} & Record<string, unknown>;

export function getEffectiveThresholds(aquarium: AquariumLike, ruleConfig: RuleConfigSnapshot | null): EffectiveThresholds | null {
  if (!ruleConfig?.loaded) return null;
  return resolveLiveAquariumThresholds(aquarium, selectSpeciesConfig(aquarium, ruleConfig.speciesById));
}

/** Parameters whose effective range differs from the species default ("Custom" badge). */
export function getCustomThresholdKeys(
  thresholds: EffectiveThresholds | null,
  aquarium: AquariumLike,
  ruleConfig: RuleConfigSnapshot | null
): string[] {
  if (!thresholds || !ruleConfig?.loaded) return [];
  const defaults = resolveThresholds(selectSpeciesConfig(aquarium, ruleConfig.speciesById)).values;
  return thresholds.overridden.filter((key) => {
    const base = defaults[key];
    const value = thresholds.values[key];
    return base?.min !== value?.min || base?.max !== value?.max;
  });
}

/** Client-side evaluation with the same engine and the Firestore rules (fallback only). */
export function evaluateAquariumReading(
  aquarium: AquariumLike,
  reading: Record<string, unknown> | null,
  ruleConfig: RuleConfigSnapshot | null,
  serverBioload: BioloadLevel | null = null
): EngineResult | null {
  if (!ruleConfig?.loaded) return null;
  const configuredSpecies = selectSpeciesConfig(aquarium, ruleConfig.speciesById);
  const enabledRules = ruleConfig.rules.filter((rule) => rule.enabled);
  const ruleSetApproved = enabledRules.length > 0 && enabledRules.every((rule) => rule.status === 'approved');
  // Match web: species bioload bands stay gated; saved numeric limits are independent.
  const species = configuredSpecies?.status === 'approved' ? configuredSpecies : null;
  const thresholds = resolveLiveAquariumThresholds(aquarium, configuredSpecies);
  const approvedRules = ruleConfig.rules.filter((rule) => rule.enabled && rule.status === 'approved');
  const bioloadLevel = serverBioload ?? computeBioload(aquarium, species?.bioloadBandsGPerL)?.level ?? null;
  const result = evaluateAquarium(reading ? withWaterLevelProfile(aquarium, reading) : null, thresholds, approvedRules, {
    hasFiltrationSystem: aquarium.hasFiltrationSystem,
    fishCount: aquarium.fishCount,
    bioloadLevel,
  });
  return { ...result, draft: result.draft || !ruleSetApproved };
}

const UNAVAILABLE = { overall: 'unavailable' as const, perParameter: [], faults: [], draft: false };

/**
 * The condition the app shows. Same preference order as the web:
 * 1. the server summary on the aquarium doc (written by the ingest function) while fresh;
 * 2. the same engine run on the device with the live reading (fallback);
 * 3. unavailable.
 */
export function assessAquarium(options: {
  aquarium: AquariumLike;
  reading: Record<string, unknown> | null;
  source: TelemetrySource;
  now: number;
  ruleConfig: RuleConfigSnapshot | null;
  engineState?: AquariumEngineState | null;
}): AquariumConditionAssessment {
  const { source, now } = options;
  if (source === 'unavailable' || !options.reading) {
    return toConditionAssessment(UNAVAILABLE, { source: 'unavailable', assessedAt: now, origin: 'none' });
  }
  const condition = options.engineState?.condition;
  const thresholds = getEffectiveThresholds(options.aquarium, options.ruleConfig);
  if (source === 'live' && condition && now - condition.evaluatedAt <= CONDITION_SUMMARY_MAX_AGE_MS &&
      thresholds && condition.configurationKey === assessmentConfigurationKey(thresholds, options.ruleConfig!.rules) &&
      waterLevelSummaryMatches(options.aquarium, options.reading, condition)) {
    return toConditionAssessment(condition, { source, assessedAt: condition.evaluatedAt, origin: 'server' });
  }
  const result = evaluateAquariumReading(options.aquarium, options.reading, options.ruleConfig, options.engineState?.bioloadLevel ?? null);
  if (!result) {
    return toConditionAssessment(UNAVAILABLE, {
      source,
      assessedAt: now,
      origin: 'none',
      notes: [options.ruleConfig?.error || 'Thresholds and rules have not loaded from Firestore yet.'],
    });
  }
  const approvalNote = result.draft
    ? ['Saved user limits are used for classification. Recommendation-rule activation requires approved application metadata.']
    : [];
  return {
    ...toConditionAssessment(result, { source, assessedAt: now, origin: 'client', notes: approvalNote }),
    overallSeverity: result.overall,
  };
}
