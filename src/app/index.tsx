import { Redirect, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';

type Slide = { icon: SymbolViewProps['name']; title: string; body: string };

const slides: Slide[] = [
  {
    icon: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' },
    title: 'Your tank, at a glance',
    body: 'Live water readings in one place.',
  },
  {
    icon: { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' },
    title: 'Catch problems early',
    body: 'Get alerted when conditions need attention.',
  },
  {
    icon: { ios: 'checklist', android: 'task_alt', web: 'task_alt' },
    title: 'Know what to do next',
    body: 'Clear maintenance steps you can act on.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { user, emailAccessAllowed, loading } = useAuth();
  const scroller = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);

  const width = Math.min(windowWidth, MaxContentWidth);

  if (!loading && user && emailAccessAllowed) return <Redirect href="/dashboard" />;

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  const goTo = (next: number) => {
    scroller.current?.scrollTo({ x: next * width, animated: true });
    setIndex(next);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.four }]}>
      <ThemedText type="smallBold" style={[styles.brand, { color: theme.accent }]}>
        SmartAqua Pro
      </ThemedText>

      <View style={[styles.carousel, { width }]}>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          scrollEventThrottle={16}>
          {slides.map((slide) => (
            <View key={slide.title} style={[styles.slide, { width }]}>
              <View style={[styles.iconCircle, { backgroundColor: theme.accentSoft }]}>
                <SymbolView name={slide.icon} size={56} tintColor={theme.accent} weight="semibold" />
              </View>
              <ThemedText type="title" style={styles.title}>
                {slide.title}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.body}>
                {slide.body}
              </ThemedText>
            </View>
          ))}
        </ScrollView>
      </View>

      <View style={styles.dots}>
        {slides.map((slide, i) => (
          <Pressable
            key={slide.title}
            accessibilityRole="button"
            accessibilityLabel={`Slide ${i + 1} of ${slides.length}`}
            hitSlop={8}
            onPress={() => goTo(i)}
            style={[
              styles.dot,
              { backgroundColor: i === index ? theme.accent : theme.border },
              i === index && styles.dotActive,
            ]}
          />
        ))}
      </View>

      <View style={[styles.actions, { width }]}>
        <Pressable
          testID="onboarding-signup"
          onPress={() => router.push('/signup')}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={styles.primaryButtonText}>
            Create account
          </ThemedText>
        </Pressable>
        <Pressable
          testID="onboarding-login"
          onPress={() => router.push('/login')}
          style={({ pressed }) => [styles.secondaryButton, { borderColor: theme.border }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={{ color: theme.text }}>
            Log In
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
  },
  brand: {
    letterSpacing: 0.5,
  },
  carousel: {
    flex: 1,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
    gap: Spacing.three,
  },
  iconCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
  },
  body: {
    textAlign: 'center',
    maxWidth: 300,
  },
  dots: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.five,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 24,
  },
  actions: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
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
  secondaryButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
