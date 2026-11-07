import AppTabs from '@/components/app-tabs';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/context/auth-context';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

export default function TabsLayout() {
  const { emailAccessAllowed, loading, user } = useAuth();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#22d3ee" />
        <ThemedText type="small" themeColor="textSecondary">
          Loading your account…
        </ThemedText>
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (!emailAccessAllowed) {
    return <Redirect href="/verify-email" />;
  }

  return <AppTabs />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#0b1b2d',
  },
});
