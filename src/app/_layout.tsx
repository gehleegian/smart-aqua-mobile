import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAppearance, useTheme } from '@/hooks/use-theme';

import { AppBootstrap } from '@/components/app-bootstrap';
import { RememberView } from '@/components/remember-view';
import { AuthProvider } from '@/context/auth-context';

export default function RootLayout() {
  const colors = useTheme();
  const { mode } = useAppearance();
  return (
    <AuthProvider>
      <ThemeProvider value={{ ...DarkTheme, dark: mode === 'dark', colors: { ...DarkTheme.colors,
        background: colors.background, card: colors.panel,
        primary: colors.accent, text: colors.text, border: colors.border, notification: colors.danger } }}>
        <View style={[styles.background, { backgroundColor: colors.background }]}>
          <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
          <AppBootstrap />
          <RememberView />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
        </View>
      </ThemeProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },
});
