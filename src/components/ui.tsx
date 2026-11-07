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
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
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
  eyebrow?: string;
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  back?: boolean;
  right?: ReactNode;
  tabInset?: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, tabInset ? { paddingBottom: BottomTabInset + Spacing.four } : null]}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} /> : undefined}>
        <SafeAreaView edges={['top']} style={styles.page}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              {back ? (
                <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard'))} hitSlop={12}>
                  <ThemedText type="smallBold" style={{ color: theme.accent }}>‹ Back</ThemedText>
                </Pressable>
              ) : null}
              {eyebrow ? <ThemedText type="smallBold" style={{ color: theme.accent }}>{eyebrow}</ThemedText> : null}
              <ThemedText type="subtitle" accessibilityRole="header">{title}</ThemedText>
            </View>
            {right}
          </View>
          {children}
        </SafeAreaView>
      </ScrollView>
    </>
  );
}

export function Card({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.border }, style]}>
      {title || right ? (
        <View style={styles.cardHeader}>
          {title ? <ThemedText type="default" style={styles.cardTitle}>{title}</ThemedText> : <View />}
          {right}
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
  const background = variant === 'primary' ? theme.accentStrong : variant === 'danger' ? '#7f1d1d' : 'transparent';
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
      {busy ? <ActivityIndicator color="#ffffff" /> : (
        <ThemedText type="smallBold" style={{ color: variant === 'primary' || variant === 'danger' ? '#ffffff' : theme.text }}>{label}</ThemedText>
      )}
    </Pressable>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: BadgeTone; icon?: string }) {
  const theme = useTheme();
  const color = tone === 'success' ? theme.success : tone === 'warning' ? theme.warning : tone === 'danger' ? theme.danger : tone === 'info' ? theme.accent : theme.textSecondary;
  return (
    <View style={[styles.badge, { borderColor: color }]} accessible accessibilityLabel={label}>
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
    <View style={[styles.message, { borderColor: color }]} accessibilityRole="alert">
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
            style={[styles.choice, { borderColor: selected ? theme.accent : theme.border, backgroundColor: selected ? theme.backgroundSelected : 'transparent' }]}>
            <ThemedText type="smallBold" style={{ color: selected ? theme.accent : theme.text }}>{option.label}</ThemedText>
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

export function formatDateTime(epoch: number | null | undefined) {
  if (typeof epoch !== 'number' || !Number.isFinite(epoch) || epoch <= 0) return '—';
  return new Date(epoch).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatRelative(epoch: number, now = Date.now()) {
  const seconds = Math.round((now - epoch) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h ago`;
  return formatDateTime(epoch);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flexGrow: 1, alignItems: 'center', paddingBottom: Spacing.five },
  page: { width: '100%', maxWidth: MaxContentWidth, paddingHorizontal: Spacing.three, gap: Spacing.three, paddingTop: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.two, paddingTop: Spacing.two },
  headerCopy: { flex: 1, gap: Spacing.one },
  card: { borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  cardTitle: { fontWeight: '700' },
  button: { minHeight: 46, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.three },
  buttonCompact: { minHeight: 38, paddingHorizontal: Spacing.two },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, letterSpacing: 0.3 },
  message: { borderWidth: 1, borderRadius: 12, padding: Spacing.two },
  field: { gap: Spacing.one },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.three, fontSize: 16 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, minHeight: 40, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, paddingVertical: Spacing.one },
  rowCopy: { flex: 1, gap: 2 },
  loading: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
});
