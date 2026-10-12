import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function SignupScreen() {
  const router = useRouter();
  const theme = useTheme();

  return (
    <ScrollView style={[styles.screen, { backgroundColor: 'transparent' }]}>
      <View style={styles.page}>
        <View style={styles.header}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            SMARTAQUA PRO
          </ThemedText>
          <ThemedText type="title" style={styles.title}>
            Sign Up
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            Create a SmartAqua Pro account for the mobile app.
          </ThemedText>
        </View>

        <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
          <Field label="Full Name" placeholder="Enter your full name" />
          <Field label="Email" placeholder="Enter your email" />
          <Field label="Password" placeholder="Create a password" secureTextEntry />

          <Pressable onPress={() => router.push('/dashboard')} style={styles.primaryButton}>
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              Create Account
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => router.push('/login')}
            style={[
              styles.secondaryButton,
              { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            ]}>
            <ThemedText type="smallBold" style={{ color: theme.text }}>
              Already have an account
            </ThemedText>
          </Pressable>
        </ThemedView>

        <Pressable onPress={() => router.back()}>
          <ThemedText type="small" themeColor="textSecondary">
            Back to landing
          </ThemedText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function Field({
  label,
  placeholder,
  secureTextEntry,
}: {
  label: string;
  placeholder: string;
  secureTextEntry?: boolean;
}) {
  const theme = useTheme();

  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        secureTextEntry={secureTextEntry}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  page: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: 72,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.one,
  },
  title: {
    fontSize: 34,
    lineHeight: 40,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  field: {
    gap: Spacing.one,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
  },
  primaryButton: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#0891b2',
  },
  primaryButtonText: {
    color: '#ffffff',
  },
  secondaryButton: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#e2e8f0',
  },
});
