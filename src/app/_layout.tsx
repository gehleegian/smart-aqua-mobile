import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { ImageBackground, StyleSheet, View } from 'react-native';

import { AppBootstrap } from '@/components/app-bootstrap';
import { AuthProvider } from '@/context/auth-context';

export default function RootLayout() {
  return (
    <AuthProvider>
      <ThemeProvider value={DarkTheme}>
        <ImageBackground
          source={require('@/assets/images/aquarium-hero.jpg')}
          style={styles.background}
          imageStyle={styles.image}>
          <View style={styles.overlay} />
          <View style={styles.tint} />
          <AppBootstrap />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
        </ImageBackground>
      </ThemeProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    backgroundColor: '#0b1b2d',
  },
  image: {
    opacity: 0.42,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0b1b2d',
    opacity: 0.58,
  },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(34, 211, 238, 0.08)',
  },
});
