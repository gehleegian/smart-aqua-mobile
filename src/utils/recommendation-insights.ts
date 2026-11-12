// Mobile counterpart of the web's buildInsights (RecommendationsPanel.tsx in
// smart-aqua-pro-v1). Same inputs and rules: nothing here is a new rule or
// threshold. Distances are arithmetic on the reading and its effective limit,
// guidance is quoted from approved rules only, and invalid sensor data never
// receives water-quality guidance. Returns short, structured items for a
// compact UI.
import type {
  AquariumConditionAssessment,
  EffectiveThresholds,
  MonitoringParameter,
  RuleConfig,
  WaterParameter,
} from '@/utils/monitoringAssessmentCore';

const THRESHOLD_KEYS: Partial<Record<MonitoringParameter, WaterParameter>> = {
  temperature: 'temperatureC',
  ph: 'ph',
  tds: 'tdsPpm',
  turbidity: 'turbidity',
  waterLevel: 'waterLevelPercent',
};

export type InsightStatus = 'normal' | 'warning' | 'critical' | 'sensor';

export type InsightGuidance = { ruleId: string; when: string; action: string };

export type Insight = {
  key: string;
  label: string;
  value: string | null;
  status: InsightStatus;
  /** One short line, e.g. "0.4 below max 10.5". */
  note: string;
  custom: boolean;
  guidance: InsightGuidance[];
};

function digitsFor(parameter: MonitoringParameter) {
  return parameter === 'tds' || parameter === 'waterLevel' ? 0 : 1;
}

function withUnit(value: string, unit?: string) {
  return `${value}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
}

/** The approved, unconditional rule that applies first on one side of a limit. */
export function firstApprovedRule(rules: RuleConfig[], parameter: WaterParameter, side: 'min' | 'max') {
  const ops = side === 'max' ? ['gt', 'gte'] : ['lt', 'lte'];
  return rules
    .filter((rule) => rule.enabled && rule.status === 'approved' && rule.parameter === parameter &&
      rule.condition.ref === side && ops.includes(rule.condition.op) && rule.extraChecks.length === 0)
    .sort((a, b) => (a.condition.marginPct ?? a.condition.margin ?? 0) - (b.condition.marginPct ?? b.condition.margin ?? 0) ||
      a.priority - b.priority || a.ruleId.localeCompare(b.ruleId))[0];
}

/** Null when there is no live assessment: the UI shows "waiting for live readings". */
export function buildInsights(
  assessment: AquariumConditionAssessment | null | undefined,
  thresholds: EffectiveThresholds | null | undefined,
  rules: RuleConfig[],
): Insight[] | null {
  if (!assessment || assessment.source !== 'live') return null;
  const insights: Insight[] = [];
  for (const item of assessment.parameters) {
    if (item.notMonitored || item.status === 'not_monitored') continue;
    const key = THRESHOLD_KEYS[item.parameter];
    const limit = key ? thresholds?.values[key] : undefined;
    const digits = digitsFor(item.parameter);
    const value = item.value === null || item.value === ''
      ? null
      : withUnit(typeof item.value === 'number' ? item.value.toFixed(digits) : String(item.value), item.unit);
    const base = { key: item.parameter, label: item.label, value, custom: Boolean(key && thresholds?.overridden.includes(key)) };

    if (item.status === 'unavailable') {
      insights.push({ ...base, status: 'sensor', note: 'Sensor or data issue', guidance: [] });
      continue;
    }
    if (item.status !== 'normal') {
      insights.push({ ...base, status: item.status, note: item.recommendation ? 'See recommendation' : 'No approved rule yet', guidance: [] });
      continue;
    }

    const guidance: InsightGuidance[] = [];
    let note = 'Within range';
    if (typeof item.value === 'number' && key && limit) {
      let nearest: { gap: number; text: string } | null = null;
      for (const side of ['max', 'min'] as const) {
        const bound = limit[side];
        if (bound === undefined) continue;
        const gap = Math.abs(bound - item.value);
        const text = `${withUnit(gap.toFixed(digits), item.unit)} ${side === 'max' ? 'below max' : 'above min'} ${withUnit(String(bound), item.unit)}`;
        if (!nearest || gap < nearest.gap) nearest = { gap, text };
        const rule = firstApprovedRule(rules, key, side);
        if (rule) guidance.push({ ruleId: rule.ruleId, when: `${side === 'max' ? 'Above' : 'Below'} ${withUnit(String(bound), item.unit)}`, action: rule.action });
      }
      if (nearest) note = nearest.text;
    }
    insights.push({ ...base, status: 'normal', note, guidance });
  }
  return insights;
}
