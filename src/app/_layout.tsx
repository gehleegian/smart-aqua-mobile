import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import { ImageBackground, StyleSheet, View } from 'react-native';

export default function RootLayout() {
  return (
    <ThemeProvider value={DarkTheme}>
      <ImageBackground
        source={require('@/assets/images/aquarium-hero.jpg')}
        style={styles.background}
        imageStyle={styles.image}>
        <View style={styles.overlay} />
        <View style={styles.tint} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </ImageBackground>
    </ThemeProvider>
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
