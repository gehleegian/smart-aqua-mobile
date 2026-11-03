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

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { getFirebaseErrorMessage } from '@/services/firebase-service';

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { firebaseError, signIn, verificationError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(firebaseError);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const profile = await signIn(email, password);
      router.replace(profile ? '/dashboard' : '/verify-email');
    } catch (loginError) {
      setError(getFirebaseErrorMessage(loginError, 'Unable to sign in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.page}>
          <View style={styles.header}>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>SMARTAQUA PRO</ThemedText>
            <ThemedText type="title" style={styles.title}>Welcome back</ThemedText>
            <ThemedText themeColor="textSecondary">
              Sign in with the same account used by the SmartAqua Pro web dashboard.
            </ThemedText>
          </View>

          <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
            <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" />
            <Field label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry />

            {error || verificationError ? (
              <View style={styles.errorBox}>
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error || verificationError}
                </ThemedText>
              </View>
            ) : null}

            <Pressable
              disabled={submitting || Boolean(firebaseError)}
              onPress={() => void handleLogin()}
              style={({ pressed }) => [styles.primaryButton, (pressed || submitting || Boolean(firebaseError)) && styles.buttonDisabled]}>
              {submitting ? <ActivityIndicator color="#ffffff" /> : (
                <ThemedText type="smallBold" style={styles.primaryButtonText}>Sign In</ThemedText>
              )}
            </Pressable>

            <Pressable onPress={() => router.push('/signup')} style={styles.textButton}>
              <ThemedText type="smallBold" style={{ color: theme.accent }}>Create a User/Caretaker account</ThemedText>
            </Pressable>
          </ThemedView>

          <Pressable onPress={() => router.replace('/')}>
            <ThemedText type="small" themeColor="textSecondary">Back to landing page</ThemedText>
          </Pressable>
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
      <TextInput {...props} placeholderTextColor={theme.textSecondary} style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  page: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.three, paddingTop: 72, paddingBottom: BottomTabInset + Spacing.four, gap: Spacing.three },
  header: { gap: Spacing.one },
  title: { fontSize: 34, lineHeight: 40 },
  card: { borderWidth: 1, borderRadius: 22, padding: Spacing.three, gap: Spacing.three },
  field: { gap: Spacing.two },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
  errorBox: { borderRadius: 12, padding: 12, backgroundColor: 'rgba(248, 113, 113, 0.1)' },
  primaryButton: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0891b2' },
  primaryButtonText: { color: '#ffffff' },
  buttonDisabled: { opacity: 0.55 },
  textButton: { alignItems: 'center', paddingVertical: Spacing.two },
});
