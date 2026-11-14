import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AdminDirectory } from '@/components/admin-directory';
import { OrgSwitcher, RoleBadge } from '@/components/org-switcher';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/app-icon';
import { Badge, Button, Card, Loading, Message, Muted, Screen, SeverityBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMobileData } from '@/hooks/use-mobile-data';
import { sensorValues } from '@/utils/sensor-presentation';
import { useTheme } from '@/hooks/use-theme';
import { readPendingInvite, useOrg } from '@/services/org-context';
import { useAquariumEngineStates, useRuleConfig } from '@/services/rule-config-service';
import type { Aquarium, DeviceTelemetry } from '@/types/domain';
import type { AquariumEngineState, RuleConfigSnapshot } from '@/utils/condition-assessment';
import { assessTelemetry, getTelemetryDisplay } from '@/utils/monitoring-assessment';

export default function TanksScreen() {
  const router = useRouter();
  const data = useMobileData();
  const org = useOrg();
  const ruleConfig = useRuleConfig(data.profile?.role !== 'Admin');
  const engineStates = useAquariumEngineStates(data.aquariums.map((aquarium) => aquarium.id));
  const [now, setNow] = useState(() => Date.now());
  const [pendingInvite, setPendingInvite] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    void readPendingInvite().then((token) => setPendingInvite(Boolean(token)));
  }, [org.memberships.length]);

  const isAdmin = data.profile?.role === 'Admin';
  const ownsAnOrg = org.memberships.some((item) => item.role === 'owner');

  return (
    <Screen
      title={isAdmin ? 'Directory' : 'Your aquariums'}
      eyebrow={isAdmin ? 'SYSTEM ADMINISTRATOR' : `Hello, ${data.profile?.name || 'SmartAqua user'}`}
      onRefresh={data.refresh}
      refreshing={data.refreshing}
      tabInset
      right={isAdmin ? <Badge label="Admin" tone="info" /> : <RoleBadge />}>
      <Message text={data.error} tone="danger" />
      {isAdmin ? <Button label="Device inventory" onPress={() => router.push('/device-inventory')} /> : null}
      {pendingInvite ? (
        <Card title="You have an invite">
          <Muted>An owner invited you to look after their tanks.</Muted>
          <Button label="Review invite" onPress={() => router.push('/accept-invite')} />
        </Card>
      ) : null}
      <OrgSwitcher />

      {data.loading ? <Loading label="Loading your aquariums…" /> : isAdmin ? (
        <AdminDirectory data={data} />
      ) : org.memberships.length === 0 ? (
        <Card title="Welcome to SmartAqua Pro">
          <ThemedText type="default">Add your first device</ThemedText>
          <Muted>Scan the QR label on your SmartAqua device. Your first device creates your organization; you become its owner.</Muted>
          <Button label="Add your first device" testID="add-first-device" onPress={() => router.push('/add-device')} />
          <ThemedText type="default" style={styles.gap}>Waiting for an invite?</ThemedText>
          <Muted>If you look after someone else’s tanks, open the invite link they sent you. Your tanks appear here once you accept it.</Muted>
        </Card>
      ) : (
        <>
          <View style={styles.sectionHeader}>
            <View style={styles.flexOne}>
              <ThemedText type="default" style={styles.title}>{org.active?.org.name ?? 'My tanks'}</ThemedText>
              <Muted>Organization: {org.active?.org.name ?? 'Not selected'}</Muted>
              <Muted>Signed in as {data.profile?.name ?? 'User'} · {org.isOwner ? 'Owner' : 'Caretaker'}</Muted>
              <Muted>{data.aquariums.length} {data.aquariums.length === 1 ? 'aquarium' : 'aquariums'} · pull down to refresh</Muted>
            </View>
            {org.isOwner || !ownsAnOrg ? <Button label="+ Add device" variant="secondary" compact testID="add-device" onPress={() => router.push('/add-device')} /> : null}
          </View>
          {data.aquariums.length === 0 ? (
            <Card>
              <Muted>
                {org.isOwner
                  ? 'This organization has no tanks yet. Add a device to create one.'
                  : 'No tanks are assigned to you yet. Ask the owner to assign you to a tank.'}
              </Muted>
            </Card>
          ) : null}
          {data.aquariums.map((aquarium) => (
            <TankCard
              key={aquarium.id}
              aquarium={aquarium}
              telemetry={data.telemetry[aquarium.id]}
              receivedAt={Math.max(now, data.telemetryReceivedAt)}
              ruleConfig={ruleConfig}
              engineState={engineStates[aquarium.id] ?? null}
              onPress={() => router.push(`/tank/${aquarium.id}`)}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

function TankCard({
  aquarium,
  telemetry,
  receivedAt,
  ruleConfig,
  engineState,
  onPress,
}: {
  aquarium: Aquarium;
  telemetry: DeviceTelemetry | null | undefined;
  receivedAt: number;
  ruleConfig: RuleConfigSnapshot;
  engineState: AquariumEngineState | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  const display = getTelemetryDisplay(telemetry, null, receivedAt);
  const readings = sensorValues(aquarium, display.telemetry);
  // The server-side `condition` summary on the aquarium doc first; the client engine only as a fallback.
  const assessment = useMemo(
    () => assessTelemetry(aquarium, display.telemetry, display.source, receivedAt, ruleConfig, engineState),
    [aquarium, display.source, display.telemetry, engineState, receivedAt, ruleConfig]
  );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${aquarium.name}, ${assessment.overallSeverity}`} testID={`tank-${aquarium.name}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <View style={[styles.tankIcon, { backgroundColor: theme.accentSoft }]}><AppIcon name="fish" size={24} /></View>
          <View style={styles.flexOne}>
            <ThemedText type="default" style={styles.title}>{aquarium.name}</ThemedText>
            <Muted>
              {display.state === 'live' ? 'Live' : display.state === 'offline' ? 'Device offline' : 'No live data'}
              {aquarium.fishCount !== undefined ? ` · ${aquarium.fishCount} fish` : ''}
            </Muted>
          </View>
          <View style={styles.badges}>
            {aquarium.status === 'setup' ? <Badge label="Setup" tone="warning" /> : null}
            <SeverityBadge severity={assessment.overallSeverity} />
          </View>
        </View>
        <View style={[styles.readings, { borderTopColor: theme.border }]}>
          {[['Temperature', readings.temperature], ['pH', readings.ph], ['TDS', readings.tds]].map(([label, value]) => <View key={label} style={styles.reading}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.readingLabel}>{label}</ThemedText>
            <ThemedText type="smallBold" style={styles.readingValue}>{value}</ThemedText>
          </View>)}
        </View>
        <View style={styles.openRow}><ThemedText type="smallBold" style={{ color: theme.accent }}>View aquarium</ThemedText><AppIcon name="chevron" size={16} /></View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  flexOne: { flex: 1, gap: 2 },
  title: { fontWeight: '700' },
  badges: { alignItems: 'flex-end', gap: 4 },
  readings: { flexDirection: 'row', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  reading: { flex: 1, minWidth: 0, gap: 4 },
  readingLabel: { fontSize: 11, lineHeight: 16 },
  readingValue: { fontSize: 16, lineHeight: 23, flexShrink: 1 },
  tankIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  openRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gap: { marginTop: Spacing.two },
});
