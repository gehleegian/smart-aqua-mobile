import { ImageBackground, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useAuth } from '@/context/auth-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const features = [
  {
    title: 'Real-time Monitoring',
    desc: 'View validated temperature, water level, TDS, pH, turbidity, equipment, and power readings.',
  },
  {
    title: 'Alert & Notification',
    desc: 'See warnings for abnormal conditions, system risks, and power interruption.',
  },
  {
    title: 'Mobile Accessible',
    desc: 'View aquarium status and key activity from a phone-first layout.',
  },
];

const objectives = [
  'Monitor aquarium conditions in real time.',
  'Use the same Firebase accounts and ownership rules as the web app.',
  'View only the aquarium profiles assigned to the signed-in owner.',
  'Prepare a mobile foundation for alerts, logs, and device control.',
];

export default function LandingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, emailAccessAllowed, loading } = useAuth();

  if (!loading && user && emailAccessAllowed) return <Redirect href="/dashboard" />;

  return (
    <ScrollView style={[styles.screen, { backgroundColor: theme.background }]}>
      <ImageBackground
        source={require('@/assets/images/aquarium-hero.jpg')}
        style={styles.heroBackground}
        imageStyle={styles.heroImage}>
        <View style={styles.heroOverlay} />
        <View style={[styles.heroContent, { borderColor: theme.border }]}>
          <ThemedText type="smallBold" style={[styles.eyebrow, { color: theme.accent }]}>
            SMARTAQUA PRO MOBILE
          </ThemedText>
          <ThemedText type="title" style={styles.heroTitle}>
            Smart Aquarium Monitoring
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.heroCopy}>
            The mobile version of SmartAqua Pro for aquarium monitoring, alerts, and management.
          </ThemedText>

          <View style={styles.heroButtons}>
            <Pressable onPress={() => router.push('/login')} style={styles.primaryButton}>
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                Log In
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={() => router.push('/signup')}
              style={[
                styles.secondaryButton,
                { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              ]}>
              <ThemedText type="smallBold" style={{ color: theme.text }}>
                Sign Up
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.heroStats}>
            <Stat label="Accounts" value="Firebase" />
            <Stat label="Data" value="Owner-only" />
            <Stat label="Layout" value="Mobile" />
          </View>
        </View>
      </ImageBackground>

      <View style={styles.page}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Core Features
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            Same SmartAqua design language, adapted for mobile screens.
          </ThemedText>
        </View>

        <View style={styles.cardGrid}>
          {features.map((feature) => (
            <ThemedView
              key={feature.title}
              type="panel"
              style={[styles.featureCard, { borderColor: theme.border }]}>
              <ThemedText type="default" style={styles.cardTitle}>
                {feature.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {feature.desc}
              </ThemedText>
            </ThemedView>
          ))}
        </View>

        <ThemedView type="panel" style={[styles.sectionCard, { borderColor: theme.border }]}>
          <ThemedText type="default" style={styles.cardTitle}>
            Project Objectives
          </ThemedText>
          <View style={styles.objectiveList}>
            {objectives.map((item, index) => (
              <View key={item} style={styles.objectiveRow}>
                <View style={[styles.objectiveIndex, { backgroundColor: theme.accentSoft }]}>
                  <ThemedText type="smallBold" style={{ color: theme.accent }}>
                    0{index + 1}
                  </ThemedText>
                </View>
                <ThemedText type="small" themeColor="textSecondary" style={styles.objectiveText}>
                  {item}
                </ThemedText>
              </View>
            ))}
          </View>
        </ThemedView>

        <ThemedView type="panel" style={[styles.sectionCard, { borderColor: theme.border }]}>
          <ThemedText type="default" style={styles.cardTitle}>
            Start Here
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Enter the mobile app through the login or sign up screen.
          </ThemedText>
          <View style={styles.footerButtons}>
            <Pressable
              onPress={() => router.push('/login')}
              style={[
                styles.secondaryButton,
                { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              ]}>
              <ThemedText type="smallBold" style={{ color: theme.text }}>
                Log In
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => router.push('/signup')} style={styles.primaryButton}>
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                Sign Up
              </ThemedText>
            </Pressable>
          </View>
        </ThemedView>
      </View>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();

  return (
    <View style={[styles.statCard, { borderColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={{ color: theme.accent }}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  heroBackground: {
    minHeight: 480,
    justifyContent: 'flex-end',
  },
  heroImage: {
    opacity: 0.28,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#020617',
    opacity: 0.86,
  },
  heroContent: {
    marginHorizontal: Spacing.three,
    marginTop: 96,
    marginBottom: Spacing.three,
    borderWidth: 1,
    borderRadius: 22,
    padding: Spacing.three,
    gap: Spacing.three,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
  },
  eyebrow: {
    letterSpacing: 0,
  },
  heroTitle: {
    fontSize: 32,
    lineHeight: 38,
  },
  heroCopy: {
    maxWidth: 340,
  },
  heroButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  primaryButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#0891b2',
  },
  primaryButtonText: {
    color: '#ffffff',
  },
  secondaryButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#e2e8f0',
  },
  heroStats: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.two,
    gap: Spacing.one,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  page: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  sectionHeader: {
    gap: Spacing.one,
  },
  sectionTitle: {
    fontSize: 30,
    lineHeight: 36,
  },
  cardGrid: {
    gap: Spacing.two,
  },
  featureCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardTitle: {
    fontWeight: '600',
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  objectiveList: {
    gap: Spacing.two,
  },
  objectiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  objectiveIndex: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  objectiveText: {
    flex: 1,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
