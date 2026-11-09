import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** Presentation-only disclosure. Opening it never sends commands or changes records. */
export function DisclosureCard({ title, summary, icon, children, maxHeight, inset = false, testID }: {
  title: string; summary?: string; icon?: AppIconName; children: ReactNode;
  maxHeight?: number; inset?: boolean; testID?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const theme = useTheme();
  const body = <View style={styles.body}>{children}</View>;
  return <View style={[styles.container, !inset && { backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={expanded ? 'Collapse details' : 'Expand details'}
      accessibilityState={{ expanded }} testID={testID} onPress={() => setExpanded((value) => !value)}
      style={({ pressed }) => [styles.header, { opacity: pressed ? 0.6 : 1 }]}>
      {icon ? <AppIcon name={icon} /> : null}
      <View style={styles.copy}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {summary ? <ThemedText type="small" themeColor="textSecondary" style={styles.summary}>{summary}</ThemedText> : null}
      </View>
      <ThemedText type="small" style={{ color: theme.accent }}>{expanded ? 'Hide' : 'Show'}</ThemedText>
      <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}><AppIcon name="down" size={18} /></View>
    </Pressable>
    {expanded ? (maxHeight ? <ScrollView nestedScrollEnabled style={{ maxHeight }} showsVerticalScrollIndicator>{body}</ScrollView> : body) : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { borderRadius: 20, overflow: 'hidden' },
  header: { minHeight: 64, flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  summary: { fontSize: 12, lineHeight: 18 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 14 },
});
