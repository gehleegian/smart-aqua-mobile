import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAppearance, useTheme } from '@/hooks/use-theme';

import { AppBootstrap } from '@/components/app-bootstrap';
import { RememberView } from '@/components/remember-view';
import { AuthProvider } from '@/context/auth-context';

export default function RootLayout() {
  const colors = useTheme();
  const { mode } = useAppearance();
  const base = mode === 'light' ? DefaultTheme : DarkTheme;
  return (
    <AuthProvider>
      <ThemeProvider value={{ ...base, dark: mode === 'dark', colors: { ...base.colors,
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
