import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Colors } from '@/constants/theme';

import { AppBootstrap } from '@/components/app-bootstrap';
import { AuthProvider } from '@/context/auth-context';

export default function RootLayout() {
  return (
    <AuthProvider>
      <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors,
        background: Colors.dark.background, card: Colors.dark.panel,
        primary: Colors.dark.accent, text: Colors.dark.text, border: Colors.dark.border } }}>
        <View style={styles.background}>
          <AppBootstrap />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.dark.background },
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
    backgroundColor: Colors.dark.background,
  },
});
