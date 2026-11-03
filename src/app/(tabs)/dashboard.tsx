import { useRouter } from 'expo-router';
import { formatWaterLevel } from '@/utils/monitoringAssessmentCore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { formatReading, useMobileData } from '@/hooks/use-mobile-data';
import { useTheme } from '@/hooks/use-theme';
import type { Aquarium, DeviceTelemetry, SimulationScenario } from '@/types/domain';
import {
  assessTelemetry,
  getTelemetryDisplay,
  createSimulatedTelemetry,
} from '@/utils/monitoring-assessment';

export default function DashboardScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const data = useMobileData();
  const [selectedAquariumId, setSelectedAquariumId] = useState('');

  const selectedAquarium = useMemo(() => {
    if (data.aquariums.length === 0) return null;
    return data.aquariums.find((item) => item.id === selectedAquariumId) || data.aquariums[0];
  }, [data.aquariums, selectedAquariumId]);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={data.refreshing} onRefresh={() => void data.refresh()} tintColor={theme.accent} />}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <View style={styles.headerCopy}>
              <ThemedText type="smallBold" style={{ color: theme.accent }}>
                {data.profile?.role === 'Admin' ? 'SYSTEM ADMINISTRATOR' : 'USER / CARETAKER'}
              </ThemedText>
              <ThemedText type="title" style={styles.title}>
                Hello, {data.profile?.name || 'SmartAqua user'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {data.profile?.role === 'Admin'
                  ? 'Account and aquarium ownership records only.'
                  : 'Your aquarium profile and current device information.'}
              </ThemedText>
            </View>
            <Pressable onPress={() => void handleSignOut()} style={[styles.outlineButton, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">Sign out</ThemedText>
            </Pressable>
          </View>

          {data.error ? <MessageCard message={data.error} tone="danger" /> : null}

          {data.loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.accent} size="large" />
              <ThemedText type="small" themeColor="textSecondary">Loading Firebase data…</ThemedText>
            </View>
          ) : data.profile?.role === 'Admin' ? (
            <AdminDashboard data={data} />
          ) : (
            <UserDashboard
              aquariums={data.aquariums}
              selectedAquarium={selectedAquarium}
              selectedAquariumId={selectedAquarium?.id || ''}
              telemetry={selectedAquarium ? data.telemetry[selectedAquarium.id] : null}
              telemetryError={selectedAquarium ? data.telemetryErrors[selectedAquarium.id] : ''}
              onSelect={setSelectedAquariumId}
            />
          )}
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

function AdminDashboard({ data }: { data: ReturnType<typeof useMobileData> }) {
  const caretakerCount = data.users.filter((user) => user.role === 'User').length;
  const adminCount = data.users.filter((user) => user.role === 'Admin').length;

  return (
    <>
      <View style={styles.summaryGrid}>
        <SummaryCard label="Accounts" value={String(data.users.length)} />
        <SummaryCard label="User/Caretakers" value={String(caretakerCount)} />
        <SummaryCard label="Administrators" value={String(adminCount)} />
        <SummaryCard label="Aquariums" value={String(data.directory.length)} />
      </View>

      <Section title="Aquarium ownership">
        {data.directory.length === 0 ? (
          <EmptyText>No aquarium directory records are available yet.</EmptyText>
        ) : data.directory.slice(0, 6).map((aquarium) => (
          <View key={aquarium.id} style={styles.directoryRow}>
            <View style={styles.flexOne}>
              <ThemedText type="smallBold">{aquarium.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Owner: {aquarium.ownerName}</ThemedText>
            </View>
            <ThemedText type="small" themeColor="textSecondary">{aquarium.tankType || 'Tank'}</ThemedText>
          </View>
        ))}
      </Section>

      <MessageCard message="Live readings, alerts, logs, and device controls are intentionally unavailable to administrators." tone="info" />
    </>
  );
}

function UserDashboard({
  aquariums,
  selectedAquarium,
  selectedAquariumId,
  telemetry,
  telemetryError,
  onSelect,
}: {
  aquariums: Aquarium[];
  selectedAquarium: Aquarium | null;
  selectedAquariumId: string;
  telemetry: DeviceTelemetry | null | undefined;
  telemetryError?: string;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [assessmentNow, setAssessmentNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setAssessmentNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [simulationScenario, setSimulationScenario] = useState<SimulationScenario>('normal');
  const simulatedTelemetry = useMemo(
    () => selectedAquarium && simulationEnabled
      ? createSimulatedTelemetry(selectedAquarium, simulationScenario)
      : null,
    [selectedAquarium, simulationEnabled, simulationScenario]
  );
  const display = getTelemetryDisplay(telemetry, simulatedTelemetry, assessmentNow);
  const displayedTelemetry = display.telemetry;
  const telemetrySource = display.source;
  const conditionAssessment = useMemo(
    () => selectedAquarium
      ? assessTelemetry(selectedAquarium, displayedTelemetry, telemetrySource, assessmentNow)
      : null,
    [displayedTelemetry, selectedAquarium, telemetrySource, assessmentNow]
  );

  if (!selectedAquarium) {
    return (
      <Section title="No aquariums yet">
        <EmptyText>Add an aquarium using the web dashboard. It will appear here under the same account.</EmptyText>
      </Section>
    );
  }

  const state = display.state;
  const stateLabel = simulationEnabled ? 'SIMULATED' : state === 'live' ? 'Live' : state === 'offline' ? 'Device offline' : 'No live data';

  return (
    <>
      {aquariums.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorRow}>
          {aquariums.map((aquarium) => (
            <Pressable
              key={aquarium.id}
              onPress={() => onSelect(aquarium.id)}
              style={[
                styles.selectorChip,
                { borderColor: aquarium.id === selectedAquariumId ? theme.accent : theme.border },
                aquarium.id === selectedAquariumId && { backgroundColor: theme.accentSoft },
              ]}>
              <ThemedText type="smallBold">{aquarium.name}</ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {__DEV__ ? (
        <ThemedView type="panel" style={[styles.simulatorPanel, { borderColor: theme.warning }]}>
          <ThemedText type="smallBold" style={{ color: theme.warning }}>
            Development telemetry simulator
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Simulated readings stay on this device and cannot operate equipment.
          </ThemedText>
          <View style={styles.simulatorActions}>
            {(['normal', 'warning', 'critical'] as SimulationScenario[]).map((scenario) => (
              <Pressable
                key={scenario}
                disabled={!simulationEnabled}
                onPress={() => setSimulationScenario(scenario)}
                style={[
                  styles.simulatorChoice,
                  { borderColor: simulationScenario === scenario ? theme.warning : theme.border },
                  !simulationEnabled && styles.disabled,
                ]}>
                <ThemedText type="small">{scenario}</ThemedText>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setSimulationEnabled((current) => !current)}
              style={[styles.simulatorToggle, { backgroundColor: simulationEnabled ? theme.danger : theme.accentStrong }]}>
              <ThemedText type="smallBold" style={styles.simulatorToggleText}>
                {simulationEnabled ? 'Stop' : 'Start'}
              </ThemedText>
            </Pressable>
          </View>
        </ThemedView>
      ) : null}

      {simulationEnabled ? (
        <MessageCard message="SIMULATED DATA — not produced by physical sensors and not saved to Firebase." tone="warning" />
      ) : null}

      <ThemedView type="panel" style={[styles.aquariumHero, { borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <ThemedText type="subtitle" style={styles.aquariumTitle}>{selectedAquarium.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {selectedAquarium.species.join(', ') || 'Species not recorded'}
            </ThemedText>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: state === 'live' ? 'rgba(52, 211, 153, 0.14)' : 'rgba(148, 163, 184, 0.12)' }]}>
            <ThemedText type="smallBold" style={{ color: state === 'live' ? theme.success : theme.textSecondary }}>{stateLabel}</ThemedText>
          </View>
        </View>

        {display.isLastKnown ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            Last-known readings — not live. Current aquarium conditions cannot be confirmed until the device reconnects.
          </ThemedText>
        ) : null}
        <View style={styles.metricGrid}>
          <Metric label="Temperature" value={displayedTelemetry?.temperatureReadingValid === false || displayedTelemetry?.waterPresent === false ? 'Invalid reading' : formatReading(displayedTelemetry?.temperatureC, ' C')} />
          <Metric label="Water level" value={formatWaterLevel(displayedTelemetry?.waterLevelPercent)} />
          <Metric label="TDS" value={displayedTelemetry?.tdsReadingValid === false ? 'Invalid reading' : formatReading(displayedTelemetry?.tdsPpm, ' ppm', 0)} />
          <Metric label="pH" value={formatReading(displayedTelemetry?.ph, '', 2)} />
          <Metric label="Turbidity" value={formatReading(displayedTelemetry?.turbidity, ' NTU', 1)} />
        </View>
      </ThemedView>

      {telemetryError && !simulationEnabled ? <MessageCard message={telemetryError} tone="warning" /> : null}

      <Section title={display.isLastKnown ? 'Last-known system status (not live)' : 'System status'}>
        <StatusRow label="Power" value={displayedTelemetry?.powerStatus || 'Not available'} />
        <StatusRow label="Filtration" value={displayedTelemetry?.filterState || 'Not available'} />
        <StatusRow label="Equipment" value={displayedTelemetry?.equipmentStatus || 'Not available'} />
        <StatusRow
          label="Last update"
          value={displayedTelemetry?.updatedAt ? new Date(displayedTelemetry.updatedAt).toLocaleString() : 'Not available'}
        />
      </Section>

      {conditionAssessment ? (
        <Section title={`Condition assessment: ${conditionAssessment.overallSeverity}`}>
          <ThemedText type="small" themeColor="textSecondary">
            Source: {conditionAssessment.source} · Rules: {conditionAssessment.ruleVersion}
          </ThemedText>
          {conditionAssessment.parameters.map((parameter) => (
            <View key={parameter.parameter} style={styles.assessmentRow}>
              <View style={styles.flexOne}>
                <ThemedText type="smallBold">{parameter.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {parameter.message}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={{ color: severityColor(parameter.severity, theme) }}>
                {parameter.severity}
              </ThemedText>
            </View>
          ))}
          <ThemedText type="smallBold">Assessment limits and calibration</ThemedText>
          {conditionAssessment.ruleNotes.map((note) => (
            <ThemedText key={note} type="small" themeColor="textSecondary">{note}</ThemedText>
          ))}
          {conditionAssessment.recommendations.map((recommendation) => (
            <ThemedText key={recommendation} type="small" themeColor="textSecondary">
              • {recommendation}
            </ThemedText>
          ))}
        </Section>
      ) : null}
    </>
  );
}

function severityColor(
  severity: 'normal' | 'warning' | 'critical' | 'unavailable',
  theme: ReturnType<typeof useTheme>
) {
  if (severity === 'normal') return theme.success;
  if (severity === 'warning') return theme.warning;
  if (severity === 'critical') return theme.danger;
  return theme.textSecondary;
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <ThemedView type="panel" style={[styles.summaryCard, { borderColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="subtitle" style={styles.summaryValue}>{value}</ThemedText>
    </ThemedView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.metricCard, { borderColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ThemedView type="panel" style={[styles.section, { borderColor: theme.border }]}>
      <ThemedText type="default" style={styles.sectionTitle}>{title}</ThemedText>
      {children}
    </ThemedView>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusRow}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold" style={styles.statusValue}>{value}</ThemedText>
    </View>
  );
}

function EmptyText({ children }: { children: React.ReactNode }) {
  return <ThemedText type="small" themeColor="textSecondary">{children}</ThemedText>;
}

function MessageCard({ message, tone }: { message: string; tone: 'danger' | 'warning' | 'info' }) {
  const theme = useTheme();
  const color = tone === 'danger' ? theme.danger : tone === 'warning' ? theme.warning : theme.accent;
  return (
    <View style={[styles.messageCard, { borderColor: color }]}>
      <ThemedText type="small" style={{ color }}>{message}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { flexGrow: 1 },
  safeArea: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.three, paddingBottom: BottomTabInset + Spacing.three },
  page: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three, paddingTop: Spacing.three, minHeight: '100%' },
  topBar: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  headerCopy: { flex: 1, gap: Spacing.one },
  title: { fontSize: 30, lineHeight: 36 },
  outlineButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  loadingState: { minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  summaryCard: { width: '48%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.one },
  summaryValue: { fontSize: 28, lineHeight: 34 },
  section: { borderWidth: 1, borderRadius: 18, padding: Spacing.three, gap: Spacing.three },
  sectionTitle: { fontWeight: '700' },
  directoryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#2a5275' },
  flexOne: { flex: 1 },
  selectorRow: { gap: Spacing.two, paddingRight: Spacing.three },
  selectorChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  aquariumHero: { borderWidth: 1, borderRadius: 22, padding: Spacing.three, gap: Spacing.three },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.two },
  aquariumTitle: { fontSize: 25, lineHeight: 31 },
  statusBadge: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  metricCard: { width: '48%', flexGrow: 1, minHeight: 78, borderWidth: 1, borderRadius: 14, padding: Spacing.two, gap: Spacing.one, justifyContent: 'center' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  statusValue: { flex: 1, textAlign: 'right' },
  messageCard: { borderWidth: 1, borderRadius: 14, padding: Spacing.three, backgroundColor: 'rgba(15, 23, 42, 0.78)' },
  simulatorPanel: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two },
  simulatorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  simulatorChoice: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  simulatorToggle: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  simulatorToggleText: { color: '#ffffff' },
  assessmentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  disabled: { opacity: 0.45 },
});
