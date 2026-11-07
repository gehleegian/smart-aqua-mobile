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
import { getCurrentUserProfile, getFirebaseErrorMessage, hasProtectedEmailAccess } from '@/services/firebase-service';
import { mfaFlows } from '@/services/mfa-service';
import { readPendingInvite } from '@/services/org-context';
import { isMfaRequiredError } from '@/utils/mfa';

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { firebaseError, signIn, verificationError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(firebaseError);
  // TOTP challenge (Sprint 5 MFA): the password step threw auth/multi-factor-auth-required.
  const [challenge, setChallenge] = useState<ReturnType<typeof mfaFlows.startChallenge> | null>(null);
  const [code, setCode] = useState('');

  // A pending invite (opened from a link before signing in) is accepted next.
  const goNext = async (verified: boolean) => {
    if (!verified) {
      router.replace('/verify-email');
      return;
    }
    router.replace((await readPendingInvite()) ? '/accept-invite' : '/dashboard');
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const profile = await signIn(email, password);
      await goNext(Boolean(profile));
    } catch (loginError) {
      if (isMfaRequiredError(loginError)) {
        try {
          setChallenge(mfaFlows.startChallenge(loginError));
        } catch (challengeError) {
          setError(getFirebaseErrorMessage(challengeError, 'Two-step verification is unavailable.'));
        }
      } else {
        setError(getFirebaseErrorMessage(loginError, 'Unable to sign in.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCode = async () => {
    if (!challenge) return;
    try {
      setSubmitting(true);
      setError('');
      const credential = await mfaFlows.resolveChallenge(challenge, code);
      const allowed = await hasProtectedEmailAccess(credential.user);
      if (allowed) await getCurrentUserProfile(credential.user);
      await goNext(allowed);
    } catch (codeError) {
      setError(getFirebaseErrorMessage(codeError, 'The code was not accepted.'));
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
            {challenge ? (
              <>
                <ThemedText type="smallBold">Two-step verification</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Enter the 6-digit code from your authenticator app ({challenge.hint.displayName || 'Authenticator app'}).
                </ThemedText>
                <Field label="Code" value={code} onChangeText={setCode} placeholder="123456" keyboardType="number-pad" maxLength={7} testID="mfa-code" />
              </>
            ) : (
              <>
                <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" testID="login-email" />
                <Field label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry testID="login-password" />
              </>
            )}

            {error || verificationError ? (
              <View style={styles.errorBox}>
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error || verificationError}
                </ThemedText>
              </View>
            ) : null}

            <Pressable
              disabled={submitting || Boolean(firebaseError)}
              testID="login-submit"
              onPress={() => void (challenge ? handleCode() : handleLogin())}
              style={({ pressed }) => [styles.primaryButton, (pressed || submitting || Boolean(firebaseError)) && styles.buttonDisabled]}>
              {submitting ? <ActivityIndicator color="#ffffff" /> : (
                <ThemedText type="smallBold" style={styles.primaryButtonText}>{challenge ? 'Verify code' : 'Sign In'}</ThemedText>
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
