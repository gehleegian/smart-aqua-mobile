import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, formatRelative, Loading, Message, Muted, Screen, SeverityBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import {
  markAllNotificationsRead,
  setNotificationRead,
  subscribeToNotifications,
  type InboxNotification,
} from '@/services/inbox-service';
import { markAlertRead } from '@/services/monitoring-service';
import { routeForPage } from '@/utils/notification-routes';

const PAGE_SIZE = 50;

export default function InboxScreen() {
  const router = useRouter();
  const theme = useTheme();
  const uid = useAuth().user?.uid ?? '';
  const [max, setMax] = useState(PAGE_SIZE);
  const [state, setState] = useState<{ uid: string; items: InboxNotification[] } | null>(null);
  const [error, setError] = useState('');
  const items = state?.uid === uid ? state.items : null;

  useEffect(() => {
    if (!uid) return undefined;
    return subscribeToNotifications(uid, max,
      (next) => { setState({ uid, items: next }); setError(''); },
      () => setError('Notifications could not be loaded.'));
  }, [uid, max]);

  const setRead = (id: string, read: boolean) =>
    void setNotificationRead(id, read).catch(() => setError('Could not update the notification.'));

  const open = (item: InboxNotification) => {
    if (!item.read) setRead(item.id, true);
    // Web parity: opening the notification also reads its alert.
    if (item.sourceAlertId) void markAlertRead(item.sourceAlertId).catch(() => undefined);
    const route = routeForPage(item.link.page, item.link.aquariumId);
    if (route !== '/inbox') router.push(route as never);
  };

  return (
    <Screen title="Inbox" eyebrow="Notifications" tabInset>
      <Message text={error} tone="danger" />
      {items?.some((item) => !item.read) ? (
        <Button label="Mark all read" testID="inbox-mark-all" variant="secondary" compact
          onPress={() => void markAllNotificationsRead(uid).catch(() => setError('Could not mark all read.'))} />
      ) : null}
      {!items ? (error ? null : <Loading label="Loading notifications…" />) : items.length === 0 ? <Muted>No notifications yet.</Muted> : items.map((item) => (
        <View key={item.id} style={[styles.row, { borderColor: item.read ? theme.border : theme.accent, backgroundColor: theme.panel }]}>
          <Pressable accessibilityRole="button" testID={`inbox-open-${item.id}`} onPress={() => open(item)} style={styles.content}>
            <ThemedText type="smallBold">{item.read ? '' : '● '}{item.title}</ThemedText>
            <ThemedText type="small">{item.body}</ThemedText>
            <View style={styles.meta}>
              {item.severity === 'info' ? <Badge label={item.type} /> : <SeverityBadge severity={item.severity} />}
              <Muted>{formatRelative(item.createdAt)}</Muted>
            </View>
          </Pressable>
          <Button label={item.read ? 'Mark unread' : 'Mark read'} testID={`inbox-toggle-${item.id}`} variant="ghost" compact
            onPress={() => setRead(item.id, !item.read)} />
        </View>
      ))}
      {items && items.length >= max ? <Button label="Show older" variant="secondary" onPress={() => setMax(max + PAGE_SIZE)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: 1, borderRadius: 16, padding: 14, gap: Spacing.two },
  content: { gap: 6, minHeight: 44 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
});
