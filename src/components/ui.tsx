// Small shared building blocks for the parity screens, in Gian's dark theme.
// Every severity is shown with a word and a shape, never by colour alone
// (same rule as the web's ConditionBadges).
import { Stack, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, type AppIconName } from '@/components/app-icon';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AssessmentSeverity } from '@/utils/monitoringAssessmentCore';

export function Screen({
  title,
  eyebrow,
  children,
  onRefresh,
  refreshing = false,
  back = false,
  right,
  tabInset = false,
}: {
  title: string;
  eyebrow?: ReactNode;
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  back?: boolean;
  right?: ReactNode;
  tabInset?: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" style={styles.backButton}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard'))}>
            <AppIcon name="back" color={theme.text} />
          </Pressable>
        ) : null}
        <View style={styles.headerCopy}>
          {typeof eyebrow === 'string' && eyebrow ? <ThemedText type="smallBold" style={[styles.eyebrow, { color: theme.textSecondary }]}>{eyebrow}</ThemedText> : eyebrow || null}
          <ThemedText type="subtitle" accessibilityRole="header" style={styles.screenTitle}>{title}</ThemedText>
        </View>
        {right ? <View style={styles.headerRight}>{right}</View> : null}
      </View>
      <ScrollView
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: (tabInset ? BottomTabInset : insets.bottom) + Spacing.four }]}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} /> : undefined}>
        <View style={styles.page}>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.border }, style]}>
      {title || right ? (
        <View style={styles.cardHeader}>
          {title ? <ThemedText type="default" style={styles.cardTitle}>{title}</ThemedText> : <View />}
          {right ? <View style={styles.cardRight}>{right}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  testID,
  accessibilityLabel,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  compact?: boolean;
}) {
  const theme = useTheme();
  const background = variant === 'primary' ? theme.accentStrong : variant === 'danger' ? theme.dangerStrong : 'transparent';
  const border = variant === 'ghost' ? 'transparent' : variant === 'danger' ? theme.danger : variant === 'primary' ? theme.accentStrong : theme.border;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      testID={testID}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: background, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
      ]}>
      {busy ? <ActivityIndicator color={variant === 'primary' ? theme.onAccent : variant === 'danger' ? '#ffffff' : theme.text} /> : (
        <ThemedText type="smallBold" style={{ color: variant === 'primary' ? theme.onAccent : variant === 'danger' ? '#ffffff' : theme.text, textAlign: 'center', flexShrink: 1 }}>{label}</ThemedText>
      )}
    </Pressable>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: BadgeTone; icon?: string }) {
  const theme = useTheme();
  const color = tone === 'success' ? theme.success : tone === 'warning' ? theme.warning : tone === 'danger' ? theme.danger : tone === 'info' ? theme.accent : theme.textSecondary;
  return (
    <View style={[styles.badge, { borderColor: `${color}40`, backgroundColor: `${color}12` }]} accessible accessibilityLabel={label}>
      <ThemedText type="smallBold" style={[styles.badgeText, { color }]}>{icon ? `${icon} ` : ''}{label}</ThemedText>
    </View>
  );
}

const SEVERITY_ICON: Record<AssessmentSeverity, string> = { normal: '✓', warning: '▲', critical: '◆', unavailable: '?' };
const SEVERITY_LABEL: Record<AssessmentSeverity, string> = { normal: 'NORMAL', warning: 'WARNING', critical: 'CRITICAL', unavailable: 'UNAVAILABLE' };

export function severityTone(severity: string): BadgeTone {
  return severity === 'normal' ? 'success' : severity === 'warning' ? 'warning' : severity === 'critical' ? 'danger' : 'neutral';
}

export function SeverityBadge({ severity }: { severity: string }) {
  const known: AssessmentSeverity = severity === 'normal' || severity === 'warning' || severity === 'critical' ? severity : 'unavailable';
  return <Badge label={SEVERITY_LABEL[known]} tone={severityTone(known)} icon={SEVERITY_ICON[known]} />;
}

export function Message({ text, tone = 'info' }: { text: string; tone?: 'info' | 'success' | 'warning' | 'danger' }) {
  const theme = useTheme();
  const color = tone === 'success' ? theme.success : tone === 'warning' ? theme.warning : tone === 'danger' ? theme.danger : theme.accent;
  if (!text) return null;
  return (
    <View style={[styles.message, { borderColor: `${color}50`, backgroundColor: `${color}0d` }]} accessibilityRole="alert">
      <ThemedText type="small" style={{ color }}>{text}</ThemedText>
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        {...props}
        style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }, props.style]}
      />
      {hint ? <ThemedText type="small" themeColor="textSecondary">{hint}</ThemedText> : null}
    </View>
  );
}

export function Choice<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.choiceRow} accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[styles.choice, { borderColor: selected ? theme.accent : theme.border, backgroundColor: selected ? theme.backgroundSelected : theme.panel, opacity: disabled ? 0.5 : 1 }]}>
            <ThemedText type="smallBold" style={{ color: selected ? theme.accent : theme.text, textAlign: 'center', flexShrink: 1 }}>{option.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row({ label, value, right }: { label: string; value?: string; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowCopy}>
        <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
        {value !== undefined ? <ThemedText type="default">{value}</ThemedText> : null}
      </View>
      {right}
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.accent} />
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
    </View>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <ThemedText type="small" themeColor="textSecondary">{children}</ThemedText>;
}

export function NavigationRow({ title, subtitle, icon, onPress }: {
  title: string; subtitle?: string; icon: AppIconName; onPress: () => void;
}) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={({ pressed }) => [styles.navigationRow, { opacity: pressed ? 0.65 : 1 }]}>
    <View style={[styles.iconTile, { backgroundColor: theme.accentSoft }]}><AppIcon name={icon} /></View>
    <View style={styles.rowCopy}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {subtitle ? <Muted>{subtitle}</Muted> : null}
    </View>
    <AppIcon name="chevron" size={18} color={theme.textSecondary} />
  </Pressable>;
}

export function formatDateTime(epoch: number | null | undefined) {
  if (typeof epoch !== 'number' || !Number.isFinite(epoch) || epoch <= 0) return '—';
  return new Date(epoch).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatRelative(epoch: number, now = Date.now()) {
  if (!Number.isFinite(epoch) || epoch <= 0) return 'Not available';
  const seconds = Math.max(0, Math.round((now - epoch) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h ago`;
  return formatDateTime(epoch);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingBottom: Spacing.five },
  page: { width: '100%', maxWidth: MaxContentWidth, paddingHorizontal: Spacing.three, gap: Spacing.three, paddingTop: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  headerCopy: { flex: 1, minWidth: 0, gap: 3 },
  headerRight: { flexShrink: 1, maxWidth: '42%', alignItems: 'flex-end' },
  screenTitle: { fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  eyebrow: { fontSize: 11, lineHeight: 16, letterSpacing: 0.6 },
  backButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', marginLeft: -8 },
  card: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 14 },
  cardHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontWeight: '600', flexShrink: 1 },
  cardRight: { flexShrink: 1, maxWidth: '100%' },
  button: { minHeight: 50, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.three, paddingVertical: 10 },
  buttonCompact: { minHeight: 44, paddingHorizontal: 14 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start', flexShrink: 1, maxWidth: '100%' },
  badgeText: { fontSize: 11, lineHeight: 16, letterSpacing: 0.15 },
  message: { borderWidth: 1, borderRadius: 14, padding: 14 },
  field: { gap: 8 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 12, fontSize: 16 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center', maxWidth: '100%', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, paddingVertical: Spacing.one },
  rowCopy: { flex: 1, gap: 2 },
  loading: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  navigationRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6 },
  iconTile: { height: 40, width: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
