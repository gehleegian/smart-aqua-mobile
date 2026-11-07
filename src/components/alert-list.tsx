import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, formatRelative, Muted, SeverityBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import {
  markAlertRead,
  subscribeToAlertRecords,
  subscribeToRecommendations,
  type AquariumAlert,
  type Recommendation,
} from '@/services/monitoring-service';
import type { Aquarium } from '@/types/domain';

type Row = AquariumAlert & { tankName: string };

/**
 * alert_records for the given tanks (created, deduplicated and resolved by the
 * Cloud Functions). Shows severity, occurrences, last seen and the linked
 * recommendation. Opening one marks it read (the only client write allowed).
 */
export function AlertList({ aquariums, compact = false, showResolved = true }: { aquariums: Aquarium[]; compact?: boolean; showResolved?: boolean }) {
  const router = useRouter();
  const [alerts, setAlerts] = useState<Record<string, AquariumAlert[]>>({});
  const [recommendations, setRecommendations] = useState<Record<string, Recommendation>>({});
  const [error, setError] = useState('');
  const key = aquariums.map((aquarium) => `${aquarium.id}:${aquarium.name}`).join('|');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const ids = key ? key.split('|').map((entry) => entry.split(':')[0]) : [];
    const unsubscribers = ids.flatMap((aquariumId) => [
      subscribeToAlertRecords(
        aquariumId,
        (items) => setAlerts((current) => ({ ...current, [aquariumId]: items })),
        (err) => setError(`Alerts are unavailable (${err.message}).`)
      ),
      subscribeToRecommendations(aquariumId, (items) =>
        setRecommendations((current) => ({ ...current, ...Object.fromEntries(items.map((item) => [item.id, item])) }))
      ),
    ]);
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [key]);

  const rows = useMemo(() => {
    const names = new Map(aquariums.map((aquarium) => [aquarium.id, aquarium.name]));
    return Object.entries(alerts)
      .filter(([aquariumId]) => names.has(aquariumId))
      .flatMap(([aquariumId, items]) => items.map((item): Row => ({ ...item, tankName: names.get(aquariumId) ?? '' })))
      .filter((item) => showResolved || item.resolvedAt === null)
      .sort((left, right) => (left.resolvedAt === null) === (right.resolvedAt === null)
        ? right.lastDetectedAt - left.lastDetectedAt
        : left.resolvedAt === null ? -1 : 1);
  }, [alerts, aquariums, showResolved]);

  if (error) return <Muted>{error}</Muted>;
  if (rows.length === 0) return <Muted>No alerts.</Muted>;

  return (
    <View style={styles.list}>
      {rows.slice(0, compact ? 5 : 100).map((alert) => {
        const linked = alert.recommendationId ? recommendations[alert.recommendationId] : undefined;
        return (
          <Pressable
            key={alert.id}
            accessibilityRole="button"
            accessibilityHint="Opens the aquarium and marks the alert read"
            onPress={() => {
              if (!alert.isRead) void markAlertRead(alert.id).catch(() => undefined);
              if (!compact) router.push(`/tank/${alert.aquariumId}`);
            }}
            style={styles.alert}>
            <View style={styles.rowBetween}>
              <ThemedText type="smallBold" style={styles.flexOne}>
                {alert.isRead ? '' : '● '}{alert.title || alert.parameter || 'Alert'}
              </ThemedText>
              <View style={styles.badges}>
                {alert.sensorFault ? <Badge label="Sensor error" tone="warning" /> : null}
                {alert.resolvedAt !== null ? <Badge label="Resolved" tone="success" /> : <SeverityBadge severity={alert.severity} />}
              </View>
            </View>
            {!compact ? <Muted>{alert.tankName}</Muted> : null}
            <ThemedText type="small">{alert.message}</ThemedText>
            <Muted>
              {alert.occurrences} occurrence{alert.occurrences === 1 ? '' : 's'} · last seen {formatRelative(alert.lastDetectedAt, now)}
              {alert.resolvedAt !== null ? ` · resolved ${formatRelative(alert.resolvedAt, now)}` : ''}
            </Muted>
            {linked ? <Muted>Recommendation ({linked.status}): {linked.action}</Muted> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  alert: { gap: 3, paddingVertical: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2a5275' },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  badges: { flexDirection: 'row', gap: 6 },
  flexOne: { flex: 1 },
});
