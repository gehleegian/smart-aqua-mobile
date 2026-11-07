import { Redirect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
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
    <View style={[styles.screen, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.four }]}>
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.accentSoft }]}>
          <SymbolView
            name={{ ios: 'drop.fill', android: 'water_drop', web: 'water_drop' }}
            size={56}
            tintColor={theme.accent}
            weight="semibold"
          />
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
          onPress={() => router.push('/login')}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={styles.primaryButtonText}>
            Log In
          </ThemedText>
        </Pressable>
        <Pressable
          testID="onboarding-signup"
          hitSlop={8}
          onPress={() => router.push('/signup')}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            New here? <ThemedText type="smallBold" style={{ color: theme.accent }}>Create account</ThemedText>
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
  },
  logo: {
    width: 112,
    height: 112,
    borderRadius: 56,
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
    backgroundColor: '#0891b2',
  },
  primaryButtonText: {
    color: '#ffffff',
  },
  link: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
});
