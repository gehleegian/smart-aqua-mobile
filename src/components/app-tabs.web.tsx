import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { AppIcon, type AppIconName } from './app-icon';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { useUnreadBadge } from '@/hooks/use-unread-count';

export default function AppTabs() {
  const { profile } = useAuth();
  const unread = useUnreadBadge();

  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="dashboard" href="/dashboard" asChild>
            <TabButton icon="fish">{profile?.role === 'Admin' ? 'Directory' : 'Tanks'}</TabButton>
          </TabTrigger>
          <TabTrigger name="alerts" href="/alerts" asChild>
            <TabButton icon="bell">Alerts</TabButton>
          </TabTrigger>
          <TabTrigger name="inbox" href="/inbox" asChild>
            <TabButton icon="inbox">{unread ? `Inbox (${unread})` : 'Inbox'}</TabButton>
          </TabTrigger>
          {profile?.role !== 'Admin' ? <TabTrigger name="team" href="/team" asChild>
            <TabButton icon="team">Team</TabButton>
          </TabTrigger> : null}
          <TabTrigger name="settings" href="/settings" asChild>
            <TabButton icon="settings">Settings</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, icon, ...props }: TabTriggerSlotProps & { icon: AppIconName }) {
  const theme = useTheme();
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.tabButtonView}>
        <AppIcon name={icon} size={22} color={isFocused ? theme.accent : theme.textSecondary} />
        <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    padding: Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    padding: 6,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 4,
    maxWidth: MaxContentWidth,
  },
  tab: { flex: 1, minWidth: 0 },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    minHeight: 60,
    paddingVertical: 6,
    paddingHorizontal: 4,
    gap: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
});
