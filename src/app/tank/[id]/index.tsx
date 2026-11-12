import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AquariumControlPanel } from '@/components/aquarium-control-panel';
import { AquariumProfileModal } from '@/components/aquarium-profile-modal';
import { CommandHistory } from '@/components/command-status';
import { ConditionPanel, LogMaintenanceModal, MaintenanceHistory, NextCleaningCard, RecommendationsPanel } from '@/components/condition';
import { AlertList } from '@/components/alert-list';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, formatDateTime, Loading, Message, Muted, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatReading, useMobileData } from '@/hooks/use-mobile-data';
import { useTheme } from '@/hooks/use-theme';
import { useOrg } from '@/services/org-context';
import { useAquariumEngineStates, useRuleConfig } from '@/services/rule-config-service';
import { getCustomThresholdKeys, getEffectiveThresholds } from '@/utils/condition-assessment';
import { assessTelemetry, getTelemetryDisplay } from '@/utils/monitoring-assessment';
import { formatWaterLevel } from '@/utils/monitoringAssessmentCore';

export default function TankScreen() {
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
  const customKeys = useMemo(
    () => (aquarium ? getCustomThresholdKeys(thresholds, aquarium as unknown as Record<string, unknown>, ruleConfig) : []),
    [aquarium, ruleConfig, thresholds]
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
  const invalidTemperature = shown?.temperatureReadingValid === false || shown?.waterPresent === false;

  return (
    <Screen
      title={aquarium.name}
      eyebrow={active?.org.name?.toUpperCase()}
      back
      onRefresh={data.refresh}
      refreshing={data.refreshing}
      right={<Badge label={state === 'live' ? 'Live' : state === 'offline' ? 'Device offline' : 'No live data'} tone={state === 'live' ? 'success' : 'neutral'} />}>
      <Message text={notice} tone="success" />
      {aquarium.status === 'setup' ? (
        <Card title="Finish setup">
          <Muted>{isOwner ? 'Add the tank size, filter and fish so the rules engine can use this tank’s profile.' : 'The owner has not finished setting up this tank yet.'}</Muted>
          {isOwner ? <Button label="Open setup wizard" onPress={() => router.push(`/setup/${aquarium.id}`)} /> : null}
        </Card>
      ) : null}

      <Card title="Live readings">
        {display.isLastKnown ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            Last-known readings — not live. Current conditions cannot be confirmed until the device reconnects.
          </ThemedText>
        ) : null}
        <View style={styles.metricGrid}>
          <Metric label="Temperature" value={invalidTemperature ? 'Sensor error' : formatReading(shown?.temperatureC, ' °C')} />
          <Metric label="Water level" value={formatWaterLevel(shown?.waterLevelPercent)} />
          <Metric label="TDS" value={shown?.tdsReadingValid === false ? 'Sensor error' : formatReading(shown?.tdsPpm, ' ppm', 0)} />
          <Metric label="pH" value={shown?.phReadingValid === false ? 'Sensor error' : formatReading(shown?.ph, '', 2)} />
          <Metric
            label="Turbidity"
            value={shown?.turbidityState === 'Clear' || shown?.turbidityState === 'Cloudy' ? shown.turbidityState : formatReading(shown?.turbidity, ' NTU', 1)}
          />
        </View>
        <Row label="Power" value={shown?.powerStatus || 'Not available'} />
        <Row label="Filtration" value={shown?.filterState || 'Not available'} />
        <Row label="Equipment" value={shown?.equipmentStatus || 'Not available'} />
        <Row label="Last update" value={shown?.updatedAt ? formatDateTime(shown.updatedAt) : 'Not available'} />
        <Message text={id ? data.telemetryErrors[id] ?? '' : ''} tone="warning" />
        <Button label="History charts" variant="secondary" compact onPress={() => router.push(`/tank/${aquarium.id}/history`)} />
      </Card>

      {assessment ? <ConditionPanel assessment={assessment} customKeys={customKeys} turbidityState={shown?.turbidityState === 'Clear' || shown?.turbidityState === 'Cloudy' ? shown.turbidityState : undefined} /> : null}

      <NextCleaningCard cleaning={engineState?.cleaning ?? null} now={now} />

      <RecommendationsPanel aquariumId={aquarium.id} aquariumName={aquarium.name} assessment={assessment} thresholds={thresholds} rules={ruleConfig.rules} />

      <Card title="Maintenance" right={<Button label="Log maintenance" compact testID="log-maintenance" onPress={() => setLogging(true)} />}>
        <MaintenanceHistory aquariumId={aquarium.id} />
      </Card>

      <Card title="Alerts">
        <AlertList aquariums={[aquarium]} compact />
      </Card>

      <AquariumControlPanel aquarium={aquarium} onChanged={data.refresh} canEditSchedule={isOwner} />

      <Card title="Command history">
        <CommandHistory aquariumId={aquarium.id} />
      </Card>

      <Card title="Reports">
        <Muted>Daily, weekly and monthly summaries with PDF and CSV.</Muted>
        <Button label="Open reports" variant="secondary" onPress={() => router.push(`/tank/${aquarium.id}/reports`)} />
      </Card>

      {isOwner ? (
        <Card title="Profile and thresholds">
          <Muted>Owners edit the tank profile and threshold overrides. Caretakers cannot.</Muted>
          <Button label="Edit profile" variant="secondary" onPress={() => setEditing(true)} />
        </Card>
      ) : null}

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

function Metric({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.metric, { borderColor: theme.border }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  metric: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 12, padding: Spacing.two, gap: 2 },
});
