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
import type { Aquarium } from '@/types/domain';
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

  const receivedAt = Math.max(now, data.telemetryReceivedAt);
  const tanks = useMemo(() => data.aquariums.map((aquarium) => {
    const display = getTelemetryDisplay(data.telemetry[aquarium.id], null, receivedAt);
    const assessment = assessTelemetry(aquarium, display.telemetry, display.source, receivedAt, ruleConfig, engineStates[aquarium.id] ?? null);
    return { aquarium, display, assessment };
  }), [data.aquariums, data.telemetry, engineStates, receivedAt, ruleConfig]);
  const isAdmin = data.profile?.role === 'Admin';
  const theme = useTheme();
  const ownsAnOrg = org.memberships.some((item) => item.role === 'owner');

  return (
    <Screen
      title={isAdmin ? 'Directory' : 'Your aquariums'}
      eyebrow={isAdmin ? 'SYSTEM ADMINISTRATOR' : (
        <ThemedText type="small" style={[styles.greeting, { color: theme.textSecondary }]}>
          Hello, <ThemedText type="smallBold" style={[styles.greetingName, { color: theme.text }]}>{data.profile?.name || 'SmartAqua user'}</ThemedText>
        </ThemedText>
      )}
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
          {tanks.length ? <AttentionSummary tanks={tanks} onAlerts={() => router.push('/alerts')} /> : null}
          {tanks.map(({ aquarium, display, assessment }) => (
            <TankCard
              key={aquarium.id}
              aquarium={aquarium}
              display={display}
              assessment={assessment}
              onPress={() => router.push(`/tank/${aquarium.id}`)}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

type TankDisplay = ReturnType<typeof getTelemetryDisplay>;
type TankAssessment = ReturnType<typeof assessTelemetry>;

/** Same idea as the web Monitoring indicator: counts only tanks with live data. */
function AttentionSummary({ tanks, onAlerts }: {
  tanks: { display: TankDisplay; assessment: TankAssessment }[];
  onAlerts: () => void;
}) {
  const theme = useTheme();
  const live = tanks.filter((tank) => tank.display.state === 'live');
  const critical = live.filter((tank) => tank.assessment.overallSeverity === 'critical').length;
  const warning = live.filter((tank) => tank.assessment.overallSeverity === 'warning').length;
  return (
    <View accessibilityRole="summary" accessibilityLiveRegion="polite" style={[styles.summary, { backgroundColor: theme.panel, borderColor: theme.border }]}>
      <View style={styles.summaryBadges}>
        {critical ? <Badge label={`${critical} Critical`} tone="danger" icon="◆" /> : null}
        {warning ? <Badge label={`${warning} Warning`} tone="warning" icon="▲" /> : null}
        {!critical && !warning ? <Muted>{live.length ? 'No active warnings' : 'No live data from any tank yet'}</Muted> : null}
      </View>
      {critical || warning ? <Button label="View alerts" variant="secondary" compact onPress={onAlerts} /> : null}
    </View>
  );
}

function TankCard({
  aquarium,
  display,
  assessment,
  onPress,
}: {
  aquarium: Aquarium;
  display: TankDisplay;
  assessment: TankAssessment;
  onPress: () => void;
}) {
  const theme = useTheme();
  const live = display.state === 'live';
  // Readings only from live data; an offline device's last values are not shown as current.
  const readings = live ? sensorValues(aquarium, display.telemetry) : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${aquarium.name}, ${live ? assessment.overallSeverity : 'no live data'}`} testID={`tank-${aquarium.name}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <View style={[styles.tankIcon, { backgroundColor: theme.accentSoft }]}><AppIcon name="fish" size={24} /></View>
          <View style={styles.flexOne}>
            <ThemedText type="default" style={styles.title}>{aquarium.name}</ThemedText>
            <Muted>
              {live ? 'Live' : display.state === 'offline' ? 'Device offline' : 'No live data'}
              {aquarium.fishCount !== undefined ? ` · ${aquarium.fishCount} fish` : ''}
            </Muted>
          </View>
          <View style={styles.badges}>
            {aquarium.status === 'setup' ? <Badge label="Setup" tone="warning" /> : null}
            {live ? <SeverityBadge severity={assessment.overallSeverity} /> : null}
          </View>
        </View>
        <View style={[styles.readings, { borderTopColor: theme.border }]}>
          {readings ? [['Temperature', readings.temperature], ['pH', readings.ph], ['TDS', readings.tds]].map(([label, value]) => <View key={label} style={styles.reading}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.readingLabel}>{label}</ThemedText>
            <ThemedText type="smallBold" style={styles.readingValue}>{value}</ThemedText>
          </View>) : <Muted>No current readings. {display.state === 'offline' ? 'The device is offline.' : 'Waiting for the device.'}</Muted>}
        </View>
        <View style={styles.openRow}><ThemedText type="smallBold" style={{ color: theme.accent }}>View aquarium</ThemedText><AppIcon name="chevron" size={16} /></View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  greeting: { fontSize: 14, lineHeight: 24 },
  greetingName: { fontSize: 20, lineHeight: 24 },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 16 },
  summary: { borderWidth: 1, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  summaryBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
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
