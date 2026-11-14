import { Directory, File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DisclosureCard } from '@/components/disclosure-card';
import { Badge, Button, Card, Choice, Field, formatDateTime, Loading, Message, Muted, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { generateReport, listReports, manilaDateKey, reportFileUrl, type GeneratedReport, type ReportType } from '@/services/history-reports-service';
import { describeWaterTrend } from '@/utils/waterTrends';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useAuth } from '@/context/auth-context';
import { useOrg } from '@/services/org-context';
import { readReportSelection, saveReportSelection, resolveSelectedReport } from '@/services/last-view';

function formatDuration(ms: number) {
  if (ms <= 0) return '0 min';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

/** FR21: list, in-app summary, generate (generateMonitoringReport), and PDF/CSV through the share sheet. */
export default function ReportsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg();
  const { user } = useAuth();
  return <ReportsContent key={`${user?.uid}:${org.active?.orgId}:${org.role}:${id}`} />;
}

function ReportsContent() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useMobileData(false);
  const org = useOrg();
  const permitted = data.aquariums.some(item => item.id === id);
  const selectionScope = `${data.profile?.id}:${org.active?.orgId}:${org.role}:${id}`;
  const [reports, setReports] = useState<GeneratedReport[] | null>(null);
  const [selected, setSelected] = useState<GeneratedReport | null>(null);
  const [type, setType] = useState<ReportType>('daily');
  const [startDate, setStartDate] = useState(() => manilaDateKey(Date.now()));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (generatedId?: string) => {
    if (!id || !permitted) return;
    try {
      const saved = await readReportSelection(selectionScope);
      const next = await listReports(id);
      setReports(next);
      setSelected((current) => resolveSelectedReport(next, current?.id, saved, generatedId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reports could not be loaded.');
      setReports([]);
    }
  }, [id, permitted, selectionScope]);

  useEffect(() => {
    if (permitted && selected && reports?.some(item => item.id === selected.id)) void saveReportSelection(selectionScope, selected.id);
  }, [permitted, selected, reports, selectionScope]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const generate = async () => {
    if (!id) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setError('Start date must be YYYY-MM-DD.');
      return;
    }
    setBusy('generate');
    setError('');
    setNotice('');
    try {
      const result = await generateReport({ aquariumId: id, reportType: type, startDate });
      setNotice('Report generated.');
      setSelected(null);
      await load(result.reportId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The report could not be generated.');
    } finally {
      setBusy('');
    }
  };

  const open = async (report: GeneratedReport, kind: 'pdf' | 'csv') => {
    const path = kind === 'pdf' ? report.pdfPath : report.csvPath;
    if (!path) return;
    setBusy(`${report.id}-${kind}`);
    setError('');
    try {
      const url = await reportFileUrl(path);
      const folder = new Directory(Paths.cache, 'reports');
      if (!folder.exists) folder.create({ intermediates: true });
      const target = new File(folder, `${report.id}.${kind}`);
      if (target.exists) target.delete();
      const file = await File.downloadFileAsync(url, target);
      if (!(await Sharing.isAvailableAsync())) throw new Error('This phone cannot open shared files.');
      await Sharing.shareAsync(file.uri, {
        mimeType: kind === 'pdf' ? 'application/pdf' : 'text/csv',
        dialogTitle: `${report.periodLabel || 'Report'} (${kind.toUpperCase()})`,
        UTI: kind === 'pdf' ? 'com.adobe.pdf' : 'public.comma-separated-values-text',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be opened.');
    } finally {
      setBusy('');
    }
  };

  if (data.loading) return <Screen title="Reports" back><Loading label="Loading aquarium…" /></Screen>;
  if (!permitted) return <Screen title="Reports" back><Message text="This aquarium is not assigned to you in the active organization." tone="warning" /></Screen>;
  return (
    <Screen title="Reports" eyebrow="MONITORING REPORTS" back onRefresh={() => void load()} refreshing={reports === null}>
      <Message text={error} tone="danger" />
      <Message text={notice} tone="success" />
      <Card title="Generate a report">
        <Choice
          options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]}
          value={type}
          onChange={setType}
        />
        <Field label="Start date (Asia/Manila, YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} autoCapitalize="none" />
        <Button label="Generate" testID="report-generate" busy={busy === 'generate'} onPress={() => void generate()} />
        <Muted>Reports are built on the server from stored readings, alerts, recommendations, maintenance and commands.</Muted>
      </Card>

      {selected ? <ReportSummary report={selected} /> : null}
      {reports === null ? <Loading label="Loading reports…" /> : reports.length === 0 ? <Card><Muted>No reports yet.</Muted></Card> : (
        <DisclosureCard key={id} title="Saved reports" summary={`${reports.length} available · summaries, PDF and CSV`} icon="assessment" maxHeight={440}>
          {reports.map((report) => (
            <View key={report.id} style={[styles.item, { borderTopColor: theme.border }]}>
              <View style={styles.rowBetween}>
                <ThemedText type="smallBold" style={styles.flexOne}>{report.periodLabel || report.reportType}</ThemedText>
                <Badge label={report.reportType} />
              </View>
              <Muted>Generated {formatDateTime(report.generatedAt)}{report.generatedByLabel ? ` by ${report.generatedByLabel}` : ''}</Muted>
              <View style={styles.buttons}>
                <View style={styles.flexOne}><Button label="Summary" compact variant={selected?.id === report.id ? 'primary' : 'secondary'} onPress={() => setSelected(report)} /></View>
                {report.pdfPath ? <View style={styles.flexOne}><Button label="PDF" compact variant="secondary" testID="report-pdf" busy={busy === `${report.id}-pdf`} onPress={() => void open(report, 'pdf')} /></View> : null}
                {report.csvPath ? <View style={styles.flexOne}><Button label="CSV" compact variant="secondary" busy={busy === `${report.id}-csv`} onPress={() => void open(report, 'csv')} /></View> : null}
              </View>
            </View>
          ))}
        </DisclosureCard>
      )}

    </Screen>
  );
}

function ReportSummary({ report }: { report: GeneratedReport }) {
  const summary = report.structuredSummary;
  if (!summary) return <Card title="Summary"><ThemedText type="small">{report.summary || 'No summary stored.'}</ThemedText></Card>;
  const overall = summary.timeInCondition?.overall ?? {};
  const totalTime = Object.values(overall).reduce((sum, value) => sum + (typeof value === 'number' ? value : 0), 0);
  const pct = (value: number | undefined) => (totalTime > 0 && value ? `${Math.round((value / totalTime) * 1000) / 10}%` : '0%');
  return (
    <Card title={`Summary · ${report.periodLabel}`}>
      {summary.thresholds?.status === 'draft' ? <Badge label="Draft configuration" tone="info" /> : null}
      <ThemedText type="small">{report.summary}</ThemedText>
      <ThemedText type="smallBold">Time in condition</ThemedText>
      <Row label="NORMAL" value={pct(overall.normal)} />
      <Row label="WARNING" value={pct(overall.warning)} />
      <Row label="CRITICAL" value={pct(overall.critical)} />
      <Row label="Sensor fault" value={pct(overall.unavailable)} />
      <Row label="No data" value={pct((overall.noData ?? 0) + (overall.notRecorded ?? 0))} />
      <ThemedText type="smallBold">Readings</ThemedText>
      <Row label="Rows stored" value={String(summary.readings?.rows ?? 0)} />
      <Row label="Completeness" value={summary.completeness?.completenessPct === null || summary.completeness?.completenessPct === undefined ? '—' : `${summary.completeness.completenessPct}%`} />
      {Object.entries(summary.readings?.perParameter ?? {}).map(([key, stats]) => (
        <Row key={key} label={`${stats.label}${stats.unit ? ` (${stats.unit})` : ''}`} value={stats.avg === null ? 'no valid readings' : `avg ${Number(stats.avg.toFixed(2))} · ${stats.min}–${stats.max} · ${stats.invalid} invalid`} />
      ))}
      <ThemedText type="smallBold">Water trends (sampled history)</ThemedText>
      <Muted>Descriptive changes only, not a forecast or a cleaning recommendation. Equal endpoints do not prove stable water or sustained recovery. Missing readings are not filled.</Muted>
      {Object.entries(summary.readings?.perParameter ?? {}).map(([key, stats]) => (
        <View key={`trend:${key}`} style={{ gap: Spacing.one }}>
          <ThemedText type="smallBold">{stats.label}</ThemedText>
          <ThemedText type="small">{describeWaterTrend(stats.trend, stats.unit)}</ThemedText>
          {stats.trend ? <Muted>
            {stats.trend.samples} distinct valid samples; {stats.trend.excluded} excluded or duplicate rows.
            {stats.trend.first && stats.trend.last ? ` Observed ${formatDateTime(stats.trend.first.at)} to ${formatDateTime(stats.trend.last.at)}.` : ''}
            {stats.trend.maxGapMs !== null ? ` Largest gap between valid samples: ${formatDuration(stats.trend.maxGapMs)}.` : ''}
          </Muted> : null}
        </View>
      ))}
      <ThemedText type="smallBold">Alerts and recommendations</ThemedText>
      <Row label="Alerts" value={`${summary.alerts?.total ?? 0} (${summary.alerts?.bySeverity?.critical ?? 0} critical, ${summary.alerts?.stillOpen ?? 0} open)`} />
      <Row label="Recommendations" value={`${summary.recommendations?.generated ?? 0} generated · ${summary.recommendations?.applied ?? 0} applied · ${summary.recommendations?.dismissed ?? 0} dismissed`} />
      <Row label="Maintenance logged" value={String(summary.maintenance?.count ?? 0)} />
      <ThemedText type="smallBold">Devices</ThemedText>
      <Row label="Commands" value={`${summary.devices?.commands?.total ?? 0} (${summary.devices?.commands?.done ?? 0} done, ${summary.devices?.commands?.noResponse ?? 0} no response)`} />
      <Row label="Power interruptions" value={`${summary.devices?.powerInterruptions?.count ?? 0} (${formatDuration(summary.devices?.powerInterruptions?.totalMs ?? 0)})`} />
      {summary.thresholds?.draftNote ? <Muted>{summary.thresholds.draftNote}</Muted> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { gap: 10, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flexOne: { flex: 1 },
  buttons: { flexDirection: 'row', gap: 6, paddingTop: 4 },
});
