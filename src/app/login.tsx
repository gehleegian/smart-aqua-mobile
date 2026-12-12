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
import { useAuth } from '@/context/auth-context';
import { recordAuthEvent } from '@/services/account-service';
import { useTheme } from '@/hooks/use-theme';
import { getCurrentUserProfile, getFirebaseErrorMessage, hasProtectedEmailAccess } from '@/services/firebase-service';
import { mfaFlows } from '@/services/mfa-service';
import { readPendingInvite } from '@/services/org-context';
import { isMfaRequiredError } from '@/utils/mfa';

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { firebaseError, notice, signIn, verificationError } = useAuth();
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
      // A temporary password shows only the change-password screen (AppNavigator).
      if (profile?.mustChangePassword) return;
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
      if (allowed) {
        await getCurrentUserProfile(credential.user);
        void recordAuthEvent('login');
      }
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
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.page, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.header}>
            <View style={[styles.logo, { backgroundColor: theme.accentSoft }]}><AppIcon name="water" size={30} /></View>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>SMARTAQUA PRO</ThemedText>
            <ThemedText type="title" style={styles.title}>Welcome back</ThemedText>
            <ThemedText themeColor="textSecondary">
              Your aquarium, at a glance. Sign in to stay connected.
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
                <Pressable accessibilityRole="button" testID="login-forgot-password" onPress={() => router.push('/forgot-password')} style={styles.forgotButton}>
                  <ThemedText type="small" style={{ color: theme.accent }}>Forgot password?</ThemedText>
                </Pressable>
              </>
            )}

            {notice ? <ThemedText type="small" style={{ color: theme.accent }}>{notice}</ThemedText> : null}

            {error || verificationError ? (
              <View style={styles.errorBox}>
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error || verificationError}
                </ThemedText>
              </View>
            ) : null}

            <Pressable
              disabled={submitting || Boolean(firebaseError)}
              accessibilityRole="button"
              testID="login-submit"
              onPress={() => void (challenge ? handleCode() : handleLogin())}
              style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.accentStrong }, (pressed || submitting || Boolean(firebaseError)) && styles.buttonDisabled]}>
              {submitting ? <ActivityIndicator color="#082f49" /> : (
                <ThemedText type="smallBold" style={styles.primaryButtonText}>{challenge ? 'Verify code' : 'Sign In'}</ThemedText>
              )}
            </Pressable>

            <Pressable accessibilityRole="button" onPress={() => router.push('/signup')} style={styles.textButton}>
              <ThemedText type="smallBold" style={{ color: theme.accent, textAlign: 'center' }}>New here? Create an account</ThemedText>
            </Pressable>
          </ThemedView>

          <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.textButton}>
            <ThemedText type="small" themeColor="textSecondary">Back</ThemedText>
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
      <TextInput accessibilityLabel={label} {...props} placeholderTextColor={theme.textSecondary} style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]} />
    </View>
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
  primaryButton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#082f49' },
  buttonDisabled: { opacity: 0.55 },
  forgotButton: { alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center', marginTop: -8 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
});
