import { ImageBackground, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const aquariums = [
  {
    name: 'Tropical Tank A',
    species: 'Guppies, Tetras',
    status: 'Stable',
    bioload: 'Medium',
    temp: '26.4 C',
    level: '85%',
    tds: '312 ppm',
  },
  {
    name: 'Goldfish Tank B',
    species: 'Goldfish',
    status: 'Warning',
    bioload: 'High',
    temp: '25.8 C',
    level: '72%',
    tds: '684 ppm',
  },
  {
    name: 'Breeding Tank D',
    species: 'Mollies',
    status: 'Stable',
    bioload: 'Medium',
    temp: '27.1 C',
    level: '88%',
    tds: '298 ppm',
  },
];

export default function AquariumsScreen() {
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
                Aquariums
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.subtitle}>
                Static tank records styled after the SmartAqua Pro web dashboard.
              </ThemedText>
            </View>
          </ImageBackground>

          <View style={styles.header}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Tank Cards
            </ThemedText>
          </View>

          <View style={styles.list}>
            {aquariums.map((aquarium) => {
              const isWarning = aquarium.status === 'Warning';

              return (
                <ThemedView
                  key={aquarium.name}
                  type="panel"
                  style={[styles.card, { borderColor: theme.border }]}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardTitleBlock}>
                      <ThemedText type="default" style={styles.cardTitle}>
                        {aquarium.name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {aquarium.species}
                      </ThemedText>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: isWarning ? '#451a03' : theme.accentSoft },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        style={{ color: isWarning ? theme.warning : theme.accent }}>
                        {aquarium.status}
                      </ThemedText>
                    </View>
                  </View>

                  <View style={styles.bioloadRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      Bioload
                    </ThemedText>
                    <ThemedText type="smallBold">{aquarium.bioload}</ThemedText>
                  </View>

                  <View style={styles.detailsGrid}>
                    <Detail label="Temp" value={aquarium.temp} />
                    <Detail label="Level" value={aquarium.level} />
                    <Detail label="TDS" value={aquarium.tds} />
                  </View>
                </ThemedView>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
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
    minHeight: 200,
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
  subtitle: {
    maxWidth: 340,
  },
  sectionTitle: {
    fontSize: 24,
    lineHeight: 30,
  },
  list: {
    gap: Spacing.two,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardTitleBlock: {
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
  bioloadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailsGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  detail: {
    flex: 1,
    gap: Spacing.one,
  },
});
