import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { readPendingInvite } from '@/services/org-context';
import { useTheme } from '@/hooks/use-theme';
import { getFirebaseErrorMessage } from '@/services/firebase-service';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const {
    emailAccessAllowed,
    refreshVerification,
    resendVerification,
    signOut,
    user,
    verificationError,
  } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleCheck = async () => {
    try {
      setChecking(true);
      setError('');
      setMessage('');
      const verified = await refreshVerification();

      if (!verified) {
        setError('Your email is not verified yet. Open the verification link, then try again.');
        return;
      }

      // The invite token opened before sign-up survives verification (AsyncStorage).
      router.replace((await readPendingInvite()) ? '/accept-invite' : '/dashboard');
    } catch (checkError) {
      setError(getFirebaseErrorMessage(checkError, 'Unable to check verification.'));
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    try {
      setResending(true);
      setError('');
      await resendVerification();
      setMessage('A new verification email was sent. Check your inbox and spam folder.');
    } catch (resendError) {
      setError(getFirebaseErrorMessage(resendError, 'Unable to resend the verification email.'));
    } finally {
      setResending(false);
    }
  };

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (emailAccessAllowed) {
    return <Redirect href="/dashboard" />;
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
          <View style={[styles.icon, { backgroundColor: theme.accentSoft }]}>
            <ThemedText type="title" style={{ color: theme.accent }}>@</ThemedText>
          </View>
          <ThemedText type="title" style={styles.title}>Verify your email</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            We sent a verification link to {user.email}. Open it before accessing your aquariums.
          </ThemedText>

          {message ? (
            <View style={styles.successBox}>
              <ThemedText type="small" style={styles.successText}>{message}</ThemedText>
            </View>
          ) : null}
          {error || verificationError ? (
            <View style={styles.errorBox}>
              <ThemedText type="small" style={{ color: theme.danger }}>
                {error || verificationError}
              </ThemedText>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={checking}
            onPress={() => void handleCheck()}
            style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.accentStrong }, (pressed || checking) && styles.disabled]}>
            {checking ? <ActivityIndicator color="#ffffff" /> : (
              <ThemedText type="smallBold" style={styles.primaryText}>I Have Verified My Email</ThemedText>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={resending}
            onPress={() => void handleResend()}
            style={({ pressed }) => [styles.secondaryButton, { borderColor: theme.border }, (pressed || resending) && styles.disabled]}>
            {resending ? <ActivityIndicator color={theme.accent} /> : (
              <ThemedText type="smallBold" style={{ color: theme.accent }}>Resend Verification Email</ThemedText>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void signOut().then(() => router.replace('/login'))}
            style={styles.textButton}>
            <ThemedText type="smallBold" themeColor="textSecondary">Use a different account</ThemedText>
          </Pressable>
        </ThemedView>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24 },
  card: { borderWidth: 1, borderRadius: 22, padding: Spacing.three, gap: Spacing.three, alignItems: 'stretch' },
  icon: { width: 64, height: 64, borderRadius: 32, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center', fontSize: 30, lineHeight: 36 },
  centerText: { textAlign: 'center' },
  successBox: { borderRadius: 12, padding: 12, backgroundColor: 'rgba(52, 211, 153, 0.1)' },
  successText: { color: '#6ee7b7' },
  errorBox: { borderRadius: 12, padding: 12, backgroundColor: 'rgba(248, 113, 113, 0.1)' },
  primaryButton: { minHeight: 50, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#ffffff' },
  secondaryButton: { minHeight: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.two },
  disabled: { opacity: 0.55 },
});
