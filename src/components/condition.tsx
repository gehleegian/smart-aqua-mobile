// Mobile counterparts of the web's ConditionBadges, ConditionPanel,
// NextCleaningCard, RecommendationsPanel, LogMaintenanceModal and
// MaintenanceHistory. They only display server/engine output and approved
// rule text; no thresholds or recommendation text are defined here.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { DisclosureCard } from '@/components/disclosure-card';
import { Badge, Button, Card, Choice, Field, formatDateTime, Message, Muted, SeverityBadge, severityTone } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  CYCLE_RESET_WATER_CHANGE_PCT,
  dismissRecommendation,
  logMaintenance,
  MAINTENANCE_TYPES,
  maintenanceLabel,
  resetsCleaningCycle,
  subscribeToMaintenance,
  subscribeToRecommendations,
  suggestedMaintenanceType,
  type MaintenanceEntry,
  type MaintenanceType,
  type Recommendation,
} from '@/services/monitoring-service';
import type { AquariumConditionAssessment, CleaningSummary, EffectiveThresholds, ParameterAssessment, RuleConfig } from '@/utils/monitoringAssessmentCore';
import { buildInsights } from '@/utils/recommendation-insights';
import { localInputValue, parseLocalDateTime } from '@/utils/local-date-time';

const OVERALL_LABEL = { normal: 'NORMAL', warning: 'WARNING', critical: 'CRITICAL', unavailable: 'UNAVAILABLE' } as const;

/** Same mapping as the web's ParameterStatusBadge. */
export function ParameterStatusBadge({ item }: { item: ParameterAssessment }) {
  if (item.parameter === 'turbidity' && item.notMonitored && (item.value === 'Clear' || item.value === 'Cloudy')) return <Badge label={item.value} tone="info" />;
  if (item.notMonitored) return <Badge label={item.value === 'Not installed' ? 'Not installed' : 'Not monitored'} tone="info" />;
  if (item.severity === 'unavailable' && item.message.startsWith('Unavailable: sensor fault')) {
    return <Badge label="Sensor error" tone="warning" icon="!" />;
  }
  return <SeverityBadge severity={item.severity} />;
}

export function ConditionPanel({
  assessment,
  customKeys,
  turbidityState,
}: {
  assessment: AquariumConditionAssessment;
  customKeys: string[];
  /** Gian's digital module: Clear/Cloudy category, shown as-is (no NTU is invented). */
  turbidityState?: 'Clear' | 'Cloudy';
}) {
  const theme = useTheme();
  const custom = new Set(customKeys);
  const PARAMETER_KEY: Record<string, string> = {
    temperature: 'temperatureC', ph: 'ph', tds: 'tdsPpm', turbidity: 'turbidity', waterLevel: 'waterLevelPercent',
  };
  return (
    <Card
      title="Condition assessment"
      right={
        <View style={styles.badgeRow}>
          {assessment.draft ? <Badge label="Draft configuration" tone="info" /> : null}
          <Badge
            label={OVERALL_LABEL[assessment.overallSeverity]}
            tone={severityTone(assessment.overallSeverity)}
            icon={assessment.overallSeverity === 'normal' ? '✓' : assessment.overallSeverity === 'warning' ? '▲' : assessment.overallSeverity === 'critical' ? '◆' : '?'}
          />
        </View>
      }>
      <Muted>
        {assessment.origin === 'server'
          ? 'Classified by the server rules engine.'
          : assessment.origin === 'client'
            ? 'Classified on this phone with the same rules (waiting for the server summary).'
            : 'No current classification.'}
      </Muted>
      {assessment.parameters.map((item) => (
        <View key={item.parameter} style={styles.parameterRow} testID={`parameter-${item.parameter}`}>
          <View style={styles.flexOne}>
            <ThemedText type="smallBold">
              {item.label}
              {item.parameter === 'turbidity' && turbidityState ? ` · ${turbidityState}` : ''}
            </ThemedText>
            <Muted>{item.message}</Muted>
            {/* Action text only from the matched, approved IF-THEN rule. */}
            {(item.severity === 'warning' || item.severity === 'critical') && item.recommendation
              ? <ThemedText type="small" style={{ color: theme.accent }}>Recommended action: {item.recommendation}</ThemedText>
              : null}
          </View>
          <View style={styles.badgeColumn}>
            <ParameterStatusBadge item={item} />
            {custom.has(PARAMETER_KEY[item.parameter] ?? '') ? <Badge label="Custom" tone="neutral" /> : null}
          </View>
        </View>
      ))}
      <DisclosureCard title="Assessment limits and calibration" inset>
        {assessment.ruleNotes.length ? assessment.ruleNotes.map((note) => <Muted key={note}>{note}</Muted>) : <Muted>No additional assessment notes.</Muted>}
      </DisclosureCard>
    </Card>
  );
}

const CLEANING_REASON: Record<CleaningSummary['reason'], string> = {
  interval: 'Regular interval for this bioload',
  tds_rise: 'Brought forward: TDS rose since the last cleaning',
  turbidity_repeat: 'Brought forward: turbidity reached WARNING twice within 24 h',
  bioload_unknown: 'Add fish weights and working volume to the profile to compute the bioload',
  no_species_config: 'No species thresholds are configured for this aquarium',
};

export function NextCleaningCard({ cleaning, now }: { cleaning: CleaningSummary | null; now: number }) {
  return (
    <Card title="Next cleaning" right={<Badge label="Draft schedule" tone="info" />}>
      {!cleaning ? (
        <Muted>The cleaning schedule appears once the rules engine has evaluated this aquarium.</Muted>
      ) : cleaning.status !== 'scheduled' || cleaning.nextCleaningDue === null ? (
        <Muted>{CLEANING_REASON[cleaning.reason]}</Muted>
      ) : (
        <>
          <ThemedText type="subtitle">{cleaning.nextCleaningDue <= now ? 'Due now' : formatDateTime(cleaning.nextCleaningDue)}</ThemedText>
          <ThemedText type="small">{CLEANING_REASON[cleaning.reason]}</ThemedText>
          <Muted>
            Bioload {cleaning.bioloadLevel ?? 'unknown'} · every {cleaning.intervalDays} days · last cleaned{' '}
            {cleaning.lastCleanedAt ? formatDateTime(cleaning.lastCleanedAt) : 'never logged'}
            {cleaning.lastCleanedSource === 'createdAt' ? ' (aquarium creation date; no cleaning logged yet)' : ''}
          </Muted>
        </>
      )}
    </Card>
  );
}

export function useRecommendations(aquariumId: string) {
  const [snapshot, setSnapshot] = useState<{ aquariumId: string; items: Recommendation[]; error: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeToRecommendations(aquariumId,
      (items) => { if (!cancelled) setSnapshot({ aquariumId, items, error: '' }); },
      () => { if (!cancelled) setSnapshot({ aquariumId, items: [], error: 'Recommendations are unavailable.' }); });
    return () => { cancelled = true; unsubscribe(); };
  }, [aquariumId]);
  const current = snapshot?.aquariumId === aquariumId ? snapshot : null;
  return { items: current?.items ?? [], error: current?.error ?? '', loading: !current };
}

const INSIGHT_TONE = { normal: 'success', warning: 'warning', critical: 'danger', sensor: 'neutral' } as const;
const INSIGHT_ICON = { normal: '✓', warning: '▲', critical: '◆', sensor: '!' } as const;

/**
 * Approved recommendations plus short, data-driven insights for every live
 * reading. Insight guidance is quoted from approved rules (see
 * recommendation-insights.ts); draft-rule recommendations stay hidden, as on
 * the web. Applied opens the maintenance log; Dismiss only changes status.
 */
export function RecommendationsPanel({
  aquariumId,
  aquariumName,
  assessment,
  thresholds,
  rules = [],
}: {
  aquariumId: string;
  aquariumName: string;
  assessment?: AquariumConditionAssessment | null;
  thresholds?: EffectiveThresholds | null;
  rules?: RuleConfig[];
}) {
  const theme = useTheme();
  const { items, error, loading } = useRecommendations(aquariumId);
  const pending = items.filter((item) => item.status === 'pending' && item.ruleStatus === 'approved');
  const insights = buildInsights(assessment, thresholds, rules);
  const [open, setOpen] = useState('');
  const [applying, setApplying] = useState<Recommendation | null>(null);
  const [savingId, setSavingId] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const dismiss = async (id: string) => {
    setSavingId(id);
    setActionError('');
    try {
      await dismissRecommendation(id);
    } catch {
      setActionError('Could not update. Try again.');
    } finally {
      setSavingId('');
    }
  };

  return (
    <DisclosureCard key={aquariumId} title="Recommendations" icon="assessment" testID="recommendations-toggle" maxHeight={420}
      summary={loading ? 'Loading recommendations…' : error || `${pending.length} active${insights ? ` · ${insights.length} insights` : ''}`}>
      <Message text={error || actionError} tone="warning" />
      <Message text={notice} tone="success" />
      {loading ? <Muted>Loading recommendations…</Muted> : null}
      {pending.map((item) => (
        <View key={item.id} style={[styles.recommendation, { borderTopColor: theme.border }]} testID="recommendation">
          <View style={styles.rowBetween}>
            <ThemedText type="smallBold" style={styles.flexOne}>{item.title}</ThemedText>
            <SeverityBadge severity={item.severity} />
          </View>
          {item.issueDetected ? <Muted>{item.issueDetected}</Muted> : null}
          <ThemedText type="small">{item.action}</ThemedText>
          {open === item.id ? (
            <>
              <Labeled label="Check first" value={item.preCheck} />
              <Labeled label="Why" value={item.basis} />
            </>
          ) : null}
          <View style={styles.buttonRow}>
            <View style={styles.flexOne}>
              <Button label="Applied" testID="recommendation-applied" compact disabled={savingId === item.id} onPress={() => { setNotice(''); setApplying(item); }} />
            </View>
            <View style={styles.flexOne}>
              <Button label="Dismiss" variant="secondary" compact busy={savingId === item.id} onPress={() => void dismiss(item.id)} />
            </View>
            <Button label={open === item.id ? 'Less' : 'More'} variant="ghost" compact onPress={() => setOpen(open === item.id ? '' : item.id)} />
          </View>
        </View>
      ))}
      {insights === null ? (
        <Muted>Waiting for live readings.</Muted>
      ) : (
        <View style={styles.insights} testID="insights">
          {insights.map((insight) => {
            const expandable = insight.guidance.length > 0;
            const expanded = open === insight.key;
            return (
              <Pressable
                key={insight.key}
                disabled={!expandable}
                onPress={() => setOpen(expanded ? '' : insight.key)}
                accessibilityRole={expandable ? 'button' : undefined}
                accessibilityState={expandable ? { expanded } : undefined}
                style={styles.insight}
                testID={`insight-${insight.key}`}>
                <View style={styles.insightRow}>
                  <Badge label={INSIGHT_ICON[insight.status]} tone={INSIGHT_TONE[insight.status]} />
                  <View style={styles.flexOne}>
                    <ThemedText type="smallBold">
                      {insight.label}{insight.value ? ` · ${insight.value}` : ''}
                    </ThemedText>
                    <Muted>{insight.note}{insight.custom ? ' · custom limit' : ''}</Muted>
                  </View>
                  {expandable ? <Muted>{expanded ? '−' : '+'}</Muted> : null}
                </View>
                {expanded
                  ? insight.guidance.map((tip) => (
                      <View key={tip.ruleId} style={styles.tip}>
                        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caps}>{tip.when}</ThemedText>
                        <ThemedText type="small">{tip.action}</ThemedText>
                      </View>
                    ))
                  : null}
              </Pressable>
            );
          })}
        </View>
      )}
      {applying ? (
        <LogMaintenanceModal
          aquariumId={aquariumId}
          aquariumName={aquariumName}
          recommendation={applying}
          onClose={() => setApplying(null)}
          onLogged={setNotice}
        />
      ) : null}
    </DisclosureCard>
  );
}

function Labeled({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View style={styles.labeled}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caps}>{label}</ThemedText>
      <ThemedText type="small">{value}</ThemedText>
    </View>
  );
}

/** FR20 log form, pre-filled from a recommendation (same fields and rules as the web). */
export function LogMaintenanceModal({
  aquariumId,
  aquariumName,
  recommendation,
  onClose,
  onLogged,
}: {
  aquariumId: string;
  aquariumName: string;
  recommendation: Recommendation | null;
  onClose: () => void;
  onLogged?: (message: string) => void;
}) {
  const theme = useTheme();
  const [type, setType] = useState<MaintenanceType>(() => suggestedMaintenanceType(recommendation));
  const [percent, setPercent] = useState('30');
  const [notes, setNotes] = useState(() => (recommendation ? `Done: ${recommendation.title}` : ''));
  const [when, setWhen] = useState(() => localInputValue(Date.now()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const resets = resetsCleaningCycle(type, Number(percent));

  const submit = async () => {
    const performedAt = parseLocalDateTime(when);
    if (performedAt === null) {
      setError('Enter when it was done as YYYY-MM-DD HH:MM.');
      return;
    }
    if (performedAt > Date.now() + 60_000) {
      setError('When it was done cannot be in the future.');
      return;
    }
    const waterChange = Number(percent);
    if (type === 'water_change' && (!Number.isFinite(waterChange) || waterChange < 1 || waterChange > 100)) {
      setError('Water changed must be 1–100%.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await logMaintenance({
        aquariumId,
        type,
        waterChangePercent: type === 'water_change' ? waterChange : null,
        notes: notes.trim(),
        performedAt,
        recommendationId: recommendation?.id ?? null,
      });
      onLogged?.(
        `Maintenance logged${result.recommendationApplied ? ' and the recommendation marked applied' : ''}.` +
        (result.resetsCleaningCycle ? ' A new cleaning cycle starts from this date.' : '')
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^.*?: /, '') : 'The maintenance could not be logged.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={saving ? undefined : onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.modal, { backgroundColor: theme.background }]}>
        <SafeAreaView style={styles.flexOne}>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle" accessibilityRole="header">Log maintenance</ThemedText>
            <Muted>{aquariumName}{recommendation ? ` · for “${recommendation.title}”` : ''}</Muted>
            <Message text={error} tone="danger" />
            {recommendation ? (
              <Card>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caps}>Recommended action</ThemedText>
                <ThemedText type="small">{recommendation.action}</ThemedText>
              </Card>
            ) : null}
            <ThemedText type="smallBold">What was done</ThemedText>
            <Choice options={MAINTENANCE_TYPES.map((item) => ({ value: item.id, label: item.label }))} value={type} onChange={setType} disabled={saving} />
            {type === 'water_change' ? (
              <Field label="Water changed (%)" keyboardType="number-pad" value={percent} onChangeText={setPercent} editable={!saving} testID="maintenance-percent" />
            ) : null}
            <Field label="When (YYYY-MM-DD HH:MM)" value={when} onChangeText={setWhen} editable={!saving} autoCapitalize="none" />
            <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={500} multiline editable={!saving} style={styles.notes} />
            <Muted>
              {resets
                ? 'This starts a new cleaning cycle: the next cleaning date is counted from this time.'
                : `A tank cleaning, or a water change of ${CYCLE_RESET_WATER_CHANGE_PCT}% or more, starts a new cleaning cycle.`}
            </Muted>
            <Button label={recommendation ? 'Log and mark applied' : 'Log maintenance'} testID="maintenance-submit" busy={saving} onPress={() => void submit()} />
            <Button label="Cancel" variant="ghost" disabled={saving} onPress={onClose} />
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function MaintenanceHistory({ aquariumId }: { aquariumId: string }) {
  const [entries, setEntries] = useState<MaintenanceEntry[]>([]);
  const [error, setError] = useState('');
  useEffect(() => subscribeToMaintenance(aquariumId, setEntries, (err) => setError(`Maintenance history is unavailable (${err.message}).`)), [aquariumId]);
  if (error) return <Muted>{error}</Muted>;
  if (entries.length === 0) return <Muted>No maintenance logged yet.</Muted>;
  return (
    <View style={styles.list}>
      {entries.slice(0, 20).map((entry) => (
        <View key={entry.id} style={styles.entry}>
          <View style={styles.rowBetween}>
            <ThemedText type="smallBold">
              {maintenanceLabel(entry.type)}{entry.waterChangePercent !== null ? ` · ${entry.waterChangePercent}%` : ''}
            </ThemedText>
            {entry.recommendationId ? <Badge label="From recommendation" tone="info" /> : null}
          </View>
          <Muted>
            {formatDateTime(entry.performedAt)} · {entry.performedByName}{entry.performedByRole ? ` (${entry.performedByRole})` : ''}
            {entry.resetsCleaningCycle ? ' · new cleaning cycle' : ''}
          </Muted>
          {entry.notes ? <ThemedText type="small">{entry.notes}</ThemedText> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  badgeColumn: { alignItems: 'flex-end', gap: 4 },
  parameterRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, paddingVertical: Spacing.one },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two },
  recommendation: { gap: 6, paddingVertical: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  labeled: { gap: 2 },
  insights: { gap: 2, paddingTop: Spacing.one },
  insight: { paddingVertical: 6, gap: 6 },
  insightRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tip: { gap: 2, paddingLeft: Spacing.five },
  caps: { textTransform: 'uppercase', fontSize: 11, letterSpacing: 0.6 },
  buttonRow: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.one },
  modal: { flex: 1 },
  modalContent: { padding: Spacing.three, gap: Spacing.three },
  notes: { minHeight: 90, textAlignVertical: 'top', paddingTop: Spacing.two },
  list: { gap: 12 },
  entry: { gap: 2 },
});
