import { Redirect, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/app-icon';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';

export default function WelcomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user, emailAccessAllowed, loading } = useAuth();

  if (!loading && user && emailAccessAllowed) return <Redirect href="/dashboard" />;

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.four }]}>
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.accentSoft }]}>
          <AppIcon name="water" size={56} />
        </View>
        <ThemedText type="title" style={styles.name}>
          SmartAqua Pro
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.description}>
          Monitor your aquarium and get clear maintenance guidance.
        </ThemedText>
      </View>

      <View style={styles.actions}>
        <Pressable
          testID="onboarding-login"
          accessibilityRole="button"
          onPress={() => router.push('/login')}
          style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.accentStrong }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={styles.primaryButtonText}>
            Log In
          </ThemedText>
        </Pressable>
        <Pressable
          testID="onboarding-signup"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/signup')}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            New here? <ThemedText type="smallBold" style={{ color: theme.accent }}>Create account</ThemedText>
          </ThemedText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  hero: {
    flex: 1,
    minHeight: 360,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
  },
  logo: {
    width: 112,
    height: 112,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  name: {
    fontSize: 32,
    lineHeight: 38,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    maxWidth: 280,
  },
  actions: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
    alignItems: 'stretch',
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#082f49',
  },
  link: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
});
