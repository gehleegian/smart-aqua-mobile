import { ImageBackground, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const summaryCards = [
  { label: 'Aquariums', value: '4', detail: '3 stable, 1 warning' },
  { label: 'Alerts', value: '1', detail: 'Water quality needs review' },
  { label: 'Device', value: 'Live', detail: 'Telemetry updated just now' },
];

const tankMetrics = [
  { label: 'Temperature', value: '26.4 C', tone: 'success' },
  { label: 'Water Level', value: '85%', tone: 'success' },
  { label: 'TDS', value: '312 ppm', tone: 'warning' },
] as const;

export default function DashboardScreen() {
  const theme = useTheme();

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: 'transparent' }]}
      contentContainerStyle={styles.scrollContent}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <ImageBackground
            source={require('@/assets/images/aquarium-hero.jpg')}
            style={styles.heroBanner}
            imageStyle={styles.heroImage}>
            <View style={styles.heroOverlay} />
            <View style={styles.heroTint} />
            <View style={styles.heroBannerContent}>
              <ThemedText type="smallBold" style={[styles.eyebrow, { color: theme.accent }]}>
                SMARTAQUA PRO
              </ThemedText>
              <ThemedText type="title" style={styles.title}>
                Dashboard
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.heroSubtitle}>
                Real-time aquarium monitoring, alerts, and device status in a mobile view.
              </ThemedText>
            </View>
          </ImageBackground>

          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Live Overview
            </ThemedText>
          </View>

          <ThemedView type="panel" style={[styles.heroCard, { borderColor: theme.border }]}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroTitleBlock}>
                <ThemedText type="default" style={styles.cardTitle}>
                  Tropical Tank A
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Medium bioload • Live data
                </ThemedText>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: theme.accentSoft }]}>
                <ThemedText type="smallBold" style={{ color: theme.accent }}>
                  Stable
                </ThemedText>
              </View>
            </View>

            <View style={styles.metricGrid}>
              {tankMetrics.map((metric) => (
                <View key={metric.label} style={[styles.metricCard, { borderColor: theme.border }]}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {metric.label}
                  </ThemedText>
                  <ThemedText type="smallBold" style={{ color: theme[metric.tone] }}>
                    {metric.value}
                  </ThemedText>
                </View>
              ))}
            </View>
          </ThemedView>

          <View style={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <ThemedView
                key={card.label}
                type="panel"
                style={[styles.summaryCard, { borderColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {card.label}
                </ThemedText>
                <ThemedText type="subtitle" style={styles.summaryValue}>
                  {card.value}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {card.detail}
                </ThemedText>
              </ThemedView>
            ))}
          </View>

          <ThemedView type="panel" style={[styles.alertCard, { borderColor: theme.border }]}>
            <View style={[styles.alertIcon, { backgroundColor: '#451a03' }]} />
            <View style={styles.alertCopy}>
              <ThemedText type="default" style={styles.cardTitle}>
                Water quality warning
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Goldfish Tank B has elevated TDS. This is mock data for the Phase 1 UI.
              </ThemedText>
            </View>
          </ThemedView>
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  safeArea: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
  },
  page: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
    paddingTop: Spacing.three,
    minHeight: '100%',
  },
  heroBanner: {
    minHeight: 250,
    borderRadius: 24,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  heroImage: {
    opacity: 0.4,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0b1b2d',
    opacity: 0.55,
  },
  heroTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(34, 211, 238, 0.05)',
  },
  heroBannerContent: {
    padding: Spacing.three,
    gap: Spacing.one,
  },
  header: {
    gap: Spacing.one,
  },
  eyebrow: {
    letterSpacing: 0,
  },
  title: {
    fontSize: 34,
    lineHeight: 40,
  },
  heroSubtitle: {
    maxWidth: 340,
  },
  sectionTitle: {
    fontSize: 24,
    lineHeight: 30,
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  heroTitleBlock: {
    flex: 1,
    gap: Spacing.one,
  },
  cardTitle: {
    fontWeight: '600',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  metricCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  summaryGrid: {
    gap: Spacing.two,
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  summaryValue: {
    fontSize: 28,
    lineHeight: 34,
  },
  alertCard: {
    borderWidth: 1,
    borderRadius: 16,
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
  },
  alertIcon: {
    width: 12,
    borderRadius: 999,
  },
  alertCopy: {
    flex: 1,
    gap: Spacing.one,
  },
});
