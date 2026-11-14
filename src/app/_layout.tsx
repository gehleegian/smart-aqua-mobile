import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme, View } from 'react-native';
import { useTheme } from '@/hooks/use-theme';

import { AppBootstrap } from '@/components/app-bootstrap';
import { AuthProvider } from '@/context/auth-context';

export default function RootLayout() {
  const colors = useTheme();
  const base = useColorScheme() === 'light' ? DefaultTheme : DarkTheme;
  return (
    <AuthProvider>
      <ThemeProvider value={{ ...base, colors: { ...base.colors,
        background: colors.background, card: colors.panel,
        primary: colors.accent, text: colors.text, border: colors.border } }}>
        <StatusBar style="auto" />
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <AppBootstrap />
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
