import { buildInsights } from '@/utils/recommendation-insights';

// Presentation fixtures only: no telemetry is generated.
const assessment = {
  overallSeverity: 'normal', source: 'live', assessedAt: 1, ruleVersion: 'rules:draft', origin: 'client', draft: true,
  recommendations: [], matchedRules: [], faults: [], ruleNotes: [],
  parameters: [
    { parameter: 'ph', label: 'pH', severity: 'normal', status: 'normal', notMonitored: false, value: 10.09421, message: '' },
    { parameter: 'temperature', label: 'Temperature', severity: 'warning', status: 'warning', notMonitored: false, value: 26, unit: '°C', message: '' },
    { parameter: 'waterLevel', label: 'Water level', severity: 'unavailable', status: 'unavailable', notMonitored: false, value: null, message: '' },
    { parameter: 'equipment', label: 'Equipment', severity: 'unavailable', status: 'not_monitored', notMonitored: true, value: 'Unknown', message: '' },
  ],
} as never;
const thresholds = { values: { ph: { min: 6.5, max: 10.5 } }, speciesId: 'goldfish', status: 'approved', overridden: ['ph'], missing: [] } as never;
const rule = (ruleId: string, side: 'min' | 'max', op: string, extra: { marginPct?: number; status?: string } = {}) => ({
  ruleId, parameter: 'ph', severity: 'warning', condition: { op, ref: side, marginPct: extra.marginPct }, extraChecks: [],
  priority: 20, title: ruleId, action: `Action ${ruleId}`, basis: '', preCheck: '', enabled: true,
  status: extra.status ?? 'approved', source: 'cited', approvedBy: null, approvedAt: null,
}) as never;

describe('recommendation insights', () => {
  it('waits for live readings instead of inventing values', () => {
    expect(buildInsights({ ...(assessment as object), source: 'unavailable' } as never, thresholds, [])).toBeNull();
  });

  it('gives short, rounded notes and skips unmonitored items', () => {
    const insights = buildInsights(assessment, thresholds, [])!;
    expect(insights.map((item) => item.key)).toEqual(['ph', 'temperature', 'waterLevel']);
    expect(insights[0]).toMatchObject({ value: '10.1', note: '0.4 below max 10.5', custom: true, guidance: [] });
    expect(insights[1]).toMatchObject({ status: 'warning', note: 'No approved rule yet' });
    expect(insights[2]).toMatchObject({ status: 'sensor', note: 'Sensor or data issue', guidance: [] });
  });

  it('quotes only the first approved rule on each side, never drafts', () => {
    const rules = [
      rule('ph_high_critical', 'max', 'gt', { marginPct: 10 }),
      rule('ph_high_warning', 'max', 'gt'),
      rule('ph_low_warning', 'min', 'lt', { status: 'draft' }),
    ];
    expect(buildInsights(assessment, thresholds, rules)![0].guidance).toEqual([
      { ruleId: 'ph_high_warning', when: 'Above 10.5', action: 'Action ph_high_warning' },
    ]);
  });
});
