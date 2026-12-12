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

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { getFirebaseErrorMessage } from '@/services/firebase-service';
import { newPasswordError, PASSWORD_RULE_HINT, passwordRuleError } from '@/utils/passwordRules';

export default function SignupScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { firebaseError, signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(firebaseError);

  const handleSignup = async () => {
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setError('Complete all account fields.');
      return;
    }
    const passwordError = newPasswordError(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      await signUp(name, email, password);
      router.replace('/verify-email');
    } catch (signupError) {
      setError(getFirebaseErrorMessage(signupError, 'Unable to create the account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.header}>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>JOIN SMARTAQUA PRO</ThemedText>
            <ThemedText type="title" style={styles.title}>Create account</ThemedText>
            <ThemedText themeColor="textSecondary">Your mobile and web access use the same Firebase account.</ThemedText>
          </View>

          <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
            <Field label="Full name" value={name} onChangeText={setName} placeholder="Enter your full name" testID="signup-name" />
            <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" testID="signup-email" />
            <Field label="Password" value={password} onChangeText={setPassword} placeholder={PASSWORD_RULE_HINT} secureTextEntry testID="signup-password" />
            {password && passwordRuleError(password) ? (
              <ThemedText type="small" testID="signup-password-rule" style={[styles.inlineError, { color: theme.danger }]}>{passwordRuleError(password)}</ThemedText>
            ) : null}
            <Field label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Repeat your password" secureTextEntry testID="signup-confirm-password" />

            {error ? (
              <View style={styles.errorBox}>
                <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>
              </View>
            ) : null}

            <Pressable
              disabled={submitting || Boolean(firebaseError)}
              accessibilityRole="button"
              testID="signup-submit"
              onPress={() => void handleSignup()}
              style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.accentStrong }, (pressed || submitting || Boolean(firebaseError)) && styles.buttonDisabled]}>
              {submitting ? <ActivityIndicator color="#082f49" /> : (
                <ThemedText type="smallBold" style={styles.primaryButtonText}>Create Account</ThemedText>
              )}
            </Pressable>

            <Pressable accessibilityRole="button" onPress={() => router.replace('/login')} style={styles.textButton}>
              <ThemedText type="smallBold" style={{ color: theme.accent, textAlign: 'center' }}>Already have an account? Sign in</ThemedText>
            </Pressable>
          </ThemedView>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type FieldProps = React.ComponentProps<typeof TextInput> & { label: string };

function Field({ label, ...props }: FieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <TextInput accessibilityLabel={label} {...props} placeholderTextColor={theme.textSecondary} style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, gap: 24 },
  header: { gap: 10 },
  title: { fontSize: 32, lineHeight: 40, letterSpacing: -0.8 },
  card: { borderWidth: 1, borderRadius: 22, padding: 20, gap: 18 },
  field: { gap: Spacing.two },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
  inlineError: { marginTop: -10 },
  errorBox: { borderRadius: 12, padding: 12, backgroundColor: 'rgba(248, 113, 113, 0.1)' },
  primaryButton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#082f49' },
  buttonDisabled: { opacity: 0.55 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
});
