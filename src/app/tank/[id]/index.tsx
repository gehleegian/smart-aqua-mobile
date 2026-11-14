import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AquariumControlPanel } from '@/components/aquarium-control-panel';
import { MonitoringNotice, MonitoringProblems } from '@/components/monitoring-attention';
import { monitoringAttention } from '@/utils/monitoring-attention';
import { AquariumProfileModal } from '@/components/aquarium-profile-modal';
import { CommandHistory } from '@/components/command-status';
import { LogMaintenanceModal, MaintenanceHistory, NextCleaningCard, RecommendationsPanel } from '@/components/condition';
import { DisclosureCard } from '@/components/disclosure-card';
import { AppIcon, type AppIconName } from '@/components/app-icon';
import { AlertList } from '@/components/alert-list';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Choice, formatDateTime, Loading, Message, Muted, NavigationRow, Row, Screen, SeverityBadge } from '@/components/ui';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useTheme } from '@/hooks/use-theme';
import { useOrg } from '@/services/org-context';
import { useAuth } from '@/context/auth-context';
import { useAquariumEngineStates, useRuleConfig } from '@/services/rule-config-service';
import { getEffectiveThresholds } from '@/utils/condition-assessment';
import { assessTelemetry, getTelemetryDisplay } from '@/utils/monitoring-assessment';
import { sensorValues } from '@/utils/sensor-presentation';
import { resolveWaterLevel } from '@/utils/waterLevelProfile';
import type { Aquarium, DeviceTelemetry } from '@/types/domain';

export default function TankScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg();
  const { user } = useAuth();
  return <TankContent key={`${user?.uid}:${org.active?.orgId}:${org.role}:${id}`} />;
}

function TankContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const data = useMobileData();
  const { isOwner, active } = useOrg();
  const ruleConfig = useRuleConfig();
  const engineStates = useAquariumEngineStates(id ? [id] : []);
  const engineState = id ? engineStates[id] ?? null : null;
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState(false);
  const [logging, setLogging] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const aquarium = data.aquariums.find((item) => item.id === id) ?? null;
  const telemetry = id ? data.telemetry[id] : undefined;
  const receivedNow = Math.max(now, data.telemetryReceivedAt);
  const display = getTelemetryDisplay(telemetry, null, receivedNow);
  const shown = display.telemetry;
  const assessment = useMemo(
    () => (aquarium ? assessTelemetry(aquarium, shown, display.source, receivedNow, ruleConfig, engineState) : null),
    [aquarium, display.source, engineState, receivedNow, ruleConfig, shown]
  );
  const thresholds = useMemo(
    () => (aquarium ? getEffectiveThresholds(aquarium as unknown as Record<string, unknown>, ruleConfig) : null),
    [aquarium, ruleConfig]
  );

  if (data.loading) return <Screen title="Aquarium" back><Loading label="Loading aquarium…" /></Screen>;
  if (!aquarium) {
    return (
      <Screen title="Aquarium" back>
        <Message text="This aquarium is not in your active organization, or you are not assigned to it." tone="warning" />
      </Screen>
    );
  }

  const state = display.state;
  const values = sensorValues(aquarium, shown);
  const caption = display.isLastKnown ? 'Last known reading' : state === 'live' ? 'Live telemetry' : 'Waiting for telemetry';
  const attention = monitoringAttention(assessment, shown, display.source);
  const severity = (parameter: string) => attention.findings.find(item => item.parameter === parameter)?.severity;

  return (
    <Screen
      title={aquarium.name}
      eyebrow={active?.org.name?.toUpperCase()}
      back
      onRefresh={data.refresh}
      refreshing={data.refreshing}
      right={<Badge label={state === 'live' ? 'Live' : state === 'offline' ? 'Device offline' : 'No live data'} tone={state === 'live' ? 'success' : 'neutral'} />}>
      <Message text={notice} tone="success" />
      <Card title={`Organization: ${active?.org.name ?? 'Not selected'}`}>
        <Muted>Signed in as {data.profile?.name ?? 'User'} · {isOwner ? 'Owner' : 'Caretaker'}</Muted>
        <ThemedText type="smallBold">Aquarium</ThemedText>
        <Choice options={data.aquariums.map(item => ({ value: item.id, label: item.name }))} value={aquarium.id}
          onChange={next => { if (data.aquariums.some(item => item.id === next)) router.replace(`/tank/${next}`); }} />
      </Card>
      <MonitoringNotice attention={attention} onRecommendations={() => router.push(`/tank/${aquarium.id}/recommendations`)} onAssessment={() => router.push(`/tank/${aquarium.id}/assessment`)} />
      {aquarium.status === 'setup' ? (
        <Card title="Finish setup">
          <Muted>{isOwner ? 'Add the tank size, filter and fish so the rules engine can use this tank’s profile.' : 'The owner has not finished setting up this tank yet.'}</Muted>
          {isOwner ? <Button label="Open setup wizard" onPress={() => router.push(`/setup/${aquarium.id}`)} /> : null}
        </Card>
      ) : null}

      <View style={styles.liveHeading}><ThemedText type="default" style={styles.sectionTitle}>Live readings</ThemedText><Muted>{shown?.updatedAt ? formatDateTime(shown.updatedAt) : 'Waiting for device'}</Muted></View>
        {display.isLastKnown ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            Last-known readings — not live. Current conditions cannot be confirmed until the device reconnects.
          </ThemedText>
        ) : null}
      <View style={styles.metricGrid}>
        <Metric label="Temperature" severity={severity('temperature')} value={values.temperature} icon="temperature" caption={caption} />
        <Metric label="Water level" severity={severity('waterLevel')} value={values.waterLevel} icon="water" caption={caption} />
        <Metric label="TDS" severity={severity('tds')} value={values.tds} icon="waves" caption={caption} />
        <Metric label="pH level" severity={severity('ph')} value={values.ph} icon="water" caption={caption} />
        <Metric label="Turbidity" severity={severity('turbidity')} value={values.turbidity} icon="waves" caption={values.turbidity === 'Unknown' || values.turbidity === 'Sensor error' ? values.turbidityDetail : caption} />
        <Metric label="Power status" severity={severity('power')} value={values.power} icon="power" caption={caption} />
      </View>
        <WaterLevelMessage aquarium={aquarium} telemetry={shown} />
        <Message text={id ? data.telemetryErrors[id] ?? '' : ''} tone="warning" />
      <MonitoringProblems attention={attention} thresholds={thresholds} />
      <Card title="Aquarium overview" right={assessment ? <SeverityBadge severity={assessment.overallSeverity} /> : null}>
        <NavigationRow title="View assessment" subtitle="Condition details and calibration notes" icon="assessment" onPress={() => router.push(`/tank/${aquarium.id}/assessment`)} />
      </Card>

      <AquariumControlPanel key={aquarium.id} aquarium={aquarium} onChanged={data.refresh} canEditSchedule={isOwner} />
      <CommandHistory key={`commands:${aquarium.id}`} aquariumId={aquarium.id} />

      <RecommendationsPanel key={`recommendations:${aquarium.id}`} aquariumId={aquarium.id} aquariumName={aquarium.name} assessment={assessment} thresholds={thresholds} rules={ruleConfig.rules} />

      <NextCleaningCard cleaning={engineState?.cleaning ?? null} now={now} />

      <Card title="Maintenance" right={<Button label="Log maintenance" compact testID="log-maintenance" onPress={() => setLogging(true)} />}>
        <DisclosureCard key={aquarium.id} title="Recent maintenance" icon="history" inset maxHeight={320}>
          <MaintenanceHistory aquariumId={aquarium.id} />
        </DisclosureCard>
      </Card>

      <Card title="Alerts">
        <AlertList key={aquarium.id} aquariums={[aquarium]} compact />
      </Card>

      <Card title="Explore this aquarium">
        <NavigationRow title="History charts" subtitle="Review past sensor readings" icon="chart" onPress={() => router.push(`/tank/${aquarium.id}/history`)} />
        <NavigationRow title="Reports" subtitle="Daily, weekly and monthly · PDF / CSV" icon="assessment" onPress={() => router.push(`/tank/${aquarium.id}/reports`)} />
        {isOwner ? <NavigationRow title="Profile and thresholds" subtitle="Tank dimensions, fish and limits" icon="settings" onPress={() => setEditing(true)} /> : null}
      </Card>
      <DisclosureCard key={`device:${aquarium.id}`} title="Device details" summary="Filtration and equipment status" icon="power">
        <Row label="Filtration" value={shown?.filterState || 'Not available'} />
        <Row label="Equipment" value={shown?.equipmentStatus || 'Not available'} />
        <Row label="Last update" value={shown?.updatedAt ? formatDateTime(shown.updatedAt) : 'Not available'} />
      </DisclosureCard>

      {editing ? (
        <AquariumProfileModal
          visible
          aquarium={aquarium}
          onClose={() => setEditing(false)}
          onSaved={(message) => {
            setEditing(false);
            setNotice(message);
          }}
        />
      ) : null}
      {logging ? (
        <LogMaintenanceModal aquariumId={aquarium.id} aquariumName={aquarium.name} recommendation={null} onClose={() => setLogging(false)} onLogged={setNotice} />
      ) : null}
    </Screen>
  );
}

type WaterLevelProps = { aquarium: Aquarium; telemetry: DeviceTelemetry | null | undefined };

function WaterLevelMessage({ aquarium, telemetry }: WaterLevelProps) {
  const level = resolveWaterLevel(aquarium, telemetry ?? {});
  return telemetry && (!level.valid || level.message !== 'Live telemetry')
    ? <Message text={level.message.replace(/^Live telemetry; /, '')} tone="warning" /> : null;
}

function Metric({ label, value, icon, caption, severity }: { label: string; value: string; icon: AppIconName; caption: string; severity?: string }) {
  const theme = useTheme();
  const status = ['Sensor error', 'Unavailable', '—', '--'].includes(value) ? 'Reading unavailable' : caption;
  return (
    <View style={[styles.metric, { borderColor: severity === 'critical' ? theme.danger : severity === 'warning' ? theme.warning : theme.border, backgroundColor: theme.panel }]} accessible accessibilityLabel={`${label}: ${value}. ${severity ?? status}.`}>
      <AppIcon name={icon} size={19} />
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="default" style={[styles.metricValue, value.length > 12 && { fontSize: 17 }]}>{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.metricCaption}>{status}</ThemedText>
      {severity === 'warning' || severity === 'critical' ? <SeverityBadge severity={severity} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metric: { flexBasis: '47%', flexGrow: 1, minWidth: 0, borderWidth: 1, borderRadius: 18, padding: 16, gap: 6 },
  metricValue: { fontSize: 23, lineHeight: 30, fontWeight: '600', letterSpacing: -0.5 },
  metricCaption: { fontSize: 11, lineHeight: 16 },
  liveHeading: { gap: 3 },
  sectionTitle: { fontWeight: '600' },
});
