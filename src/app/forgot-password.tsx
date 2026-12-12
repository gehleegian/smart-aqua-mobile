import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { requestPasswordReset } from '@/services/password-reset-service';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    setSent('');
    try {
      const result = await requestPasswordReset(email);
      if (result.ok) setSent(result.message);
      else setError(result.error);
    } finally {
      setSubmitting(false);
    }
  };

  const backToLogin = () => (router.canGoBack() ? router.back() : router.replace('/login'));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.page, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.header}>
            <View style={[styles.logo, { backgroundColor: theme.accentSoft }]}><AppIcon name="water" size={30} /></View>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>SMARTAQUA PRO</ThemedText>
            <ThemedText type="title" style={styles.title}>Reset password</ThemedText>
            <ThemedText themeColor="textSecondary">
              Enter the email you sign in with and we will send you a reset link.
            </ThemedText>
          </View>

          <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
            <View style={styles.field}>
              <ThemedText type="smallBold">Email</ThemedText>
              <TextInput
                accessibilityLabel="Email"
                testID="reset-email"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
              />
            </View>

            {error ? (
              <View style={styles.errorBox} testID="reset-error">
                <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>
              </View>
            ) : null}
            {sent ? (
              <View style={[styles.successBox, { backgroundColor: theme.accentSoft }]} testID="reset-success">
                <ThemedText type="small">{sent}</ThemedText>
              </View>
            ) : null}

            <Pressable
              disabled={submitting}
              accessibilityRole="button"
              testID="reset-submit"
              onPress={() => void handleSubmit()}
              style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.accentStrong }, (pressed || submitting) && styles.buttonDisabled]}>
              {submitting ? <ActivityIndicator color="#082f49" /> : (
                <ThemedText type="smallBold" style={styles.primaryButtonText}>Send reset link</ThemedText>
              )}
            </Pressable>

            <Pressable accessibilityRole="button" testID="reset-back-to-login" onPress={backToLogin} style={styles.textButton}>
              <ThemedText type="smallBold" style={{ color: theme.accent, textAlign: 'center' }}>Back to sign in</ThemedText>
            </Pressable>
          </ThemedView>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, gap: 24 },
  header: { gap: 10 },
  logo: { height: 60, width: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  title: { fontSize: 32, lineHeight: 40, letterSpacing: -0.8 },
  card: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 18 },
  field: { gap: Spacing.two },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
  errorBox: { borderRadius: 12, padding: 12, backgroundColor: 'rgba(248, 113, 113, 0.1)' },
  successBox: { borderRadius: 12, padding: 12 },
  primaryButton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#082f49' },
  buttonDisabled: { opacity: 0.55 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
});
