import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AlertDateFilter } from '@/components/alert-date-filter';
import { AppIcon } from '@/components/app-icon';
import { DisclosureCard } from '@/components/disclosure-card';
import { Badge, Button, formatDateTime, formatRelative, Muted, SeverityBadge } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { filterAlertsByDate, INITIAL_VISIBLE_ALERTS } from '@/utils/alerts-presentation';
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
 * recommendation. Read only on the explicit button, like the web's Acknowledge.
 */
export function AlertList({ aquariums, compact = false, showResolved = true }: { aquariums: Aquarium[]; compact?: boolean; showResolved?: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const [alerts, setAlerts] = useState<Record<string, AquariumAlert[]>>({});
  const [recommendations, setRecommendations] = useState<Record<string, Recommendation>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [date, setDate] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const key = JSON.stringify(aquariums.map((aquarium) => [aquarium.id, aquarium.name]));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const ids = (JSON.parse(key) as string[][]).map(([id]) => id);
    const unsubscribers = ids.flatMap((aquariumId) => [
      subscribeToAlertRecords(
        aquariumId,
        (items) => { if (!cancelled) { setAlerts((current) => ({ ...current, [aquariumId]: items })); setErrors((current) => ({ ...current, [aquariumId]: '' })); } },
        () => { if (!cancelled) setErrors((current) => ({ ...current, [aquariumId]: 'Alerts are unavailable. Pull down to try again.' })); }
      ),
      subscribeToRecommendations(aquariumId, (items) =>
        { if (!cancelled) setRecommendations((current) => ({ ...current, ...Object.fromEntries(items.map((item) => [item.id, item])) })); }
      ),
    ]);
    return () => { cancelled = true; unsubscribers.forEach((unsubscribe) => unsubscribe()); };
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

  const filtered = filterAlertsByDate(rows, date);
  const renderAlert = (alert: Row) => {
        const linked = alert.recommendationId ? recommendations[alert.recommendationId] : undefined;
        const expanded = expandedId === `${key}:${alert.id}`;
        return (
          <View key={alert.id} style={[styles.alert, { borderColor: theme.border, backgroundColor: theme.background }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Expands details"
            accessibilityState={{ expanded }}
            onPress={() => {
              setExpandedId(expanded ? '' : `${key}:${alert.id}`);
            }} style={styles.alertToggle}>
            <View style={styles.rowBetween}>
              <AppIcon name="bell" size={18} color={alert.severity === 'critical' ? theme.danger : theme.warning} />
              <ThemedText type="smallBold" style={styles.flexOne}>
                {alert.isRead ? '' : '● '}{alert.title || alert.parameter || 'Alert'}
              </ThemedText>
              <AppIcon name={expanded ? 'down' : 'chevron'} size={16} />
            </View>
            {!compact ? <Muted>{alert.tankName}</Muted> : null}
            <ThemedText type="small" numberOfLines={expanded ? undefined : 2}>{alert.message}</ThemedText>
            <View style={styles.badges}>
              {alert.sensorFault ? <Badge label="Sensor error" tone="warning" /> : null}
              {alert.resolvedAt !== null ? <Badge label="Resolved" tone="success" /> : <SeverityBadge severity={alert.severity} />}
              {alert.isRead ? <Badge label="Read" /> : null}
            </View>
            <Muted>
              {alert.occurrences} occurrence{alert.occurrences === 1 ? '' : 's'} · last seen {formatRelative(alert.lastDetectedAt, now)}
            </Muted>
          </Pressable>
          {expanded ? <View style={[styles.details, { borderTopColor: theme.border }]}>
            <Muted>Last detected {formatDateTime(alert.lastDetectedAt)}</Muted>
            {alert.resolvedAt !== null ? <Muted>Resolved {formatDateTime(alert.resolvedAt)}</Muted> : null}
            {linked?.aquariumId === alert.aquariumId ? <Muted>Recommendation ({linked.status}): {linked.action}</Muted> : null}
            {!alert.isRead ? <Button label="Mark as read" testID={`alert-read-${alert.id}`} variant="secondary" compact
              onPress={() => void markAlertRead(alert.id).catch(() => undefined)} /> : null}
            {!compact ? <Button label="Open aquarium" variant="secondary" compact onPress={() => router.push(`/tank/${alert.aquariumId}`)} /> : null}
          </View> : null}
          </View>
        );
  };
  const error = aquariums.map((aquarium) => errors[aquarium.id]).find(Boolean);
  return (
    <View style={styles.list}>
      <AlertDateFilter value={date} onChange={setDate} />
      <Muted>{filtered.length} matching {filtered.length === 1 ? 'alert' : 'alerts'} · recent loaded history</Muted>
      {error ? <Muted>{error}</Muted> : null}
      {filtered.length === 0 ? <Muted>{date ? 'No loaded alerts were last seen on this date.' : 'No alerts to show.'}</Muted> : null}
      {filtered.slice(0, INITIAL_VISIBLE_ALERTS).map(renderAlert)}
      {filtered.length > INITIAL_VISIBLE_ALERTS ? <DisclosureCard key={`${key}:${date}:${showResolved}`} title={`${filtered.length - INITIAL_VISIBLE_ALERTS} more alerts`} inset maxHeight={400} testID="more-alerts">
        {filtered.slice(INITIAL_VISIBLE_ALERTS).map(renderAlert)}
      </DisclosureCard> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  alert: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  alertToggle: { gap: 8, padding: 14, minHeight: 44 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flexOne: { flex: 1 },
});
