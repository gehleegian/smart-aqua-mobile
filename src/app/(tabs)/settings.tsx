import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, Switch, View } from 'react-native';

import { RoleBadge } from '@/components/org-switcher';
import { AppIcon } from '@/components/app-icon';
import { DisclosureCard } from '@/components/disclosure-card';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Choice, Field, Message, Muted, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useAppearance, useTheme } from '@/hooks/use-theme';
import { auth } from '@/firebase';
import { usingEmulators } from '@/firebase-emulators';
import { currentUserFactors, mfaEnabled, mfaFlows, mfaMockMode } from '@/services/mfa-service';
import { DEFAULT_PREFS, loadNotificationPrefs, saveNotificationPrefs, type NotificationPrefs } from '@/services/notification-prefs-service';
import { useOrg } from '@/services/org-context';
import { disablePush, enablePush, pushAvailability, pushEnabledHere, PUSH_UNAVAILABLE_TEXT, type PushAvailability } from '@/services/push-service';
import { hasTotpFactor, type EnrolledFactor, type TotpSecretLike } from '@/utils/mfa';

export default function SettingsScreen() {
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const { active } = useOrg();
  const isAdmin = profile?.role === 'Admin';
  const theme = useTheme();
  const { mode, setMode } = useAppearance();

  return (
    <Screen title="Settings" eyebrow="Make it yours" tabInset>
      <Card title="Appearance">
        <Muted>Choose soft light surfaces or the existing dark theme. This preference is saved on this device.</Muted>
        <Choice options={[{ value: 'light', label: 'Soft light' }, { value: 'dark', label: 'Dark' }]} value={mode} onChange={setMode} />
      </Card>
      <Card title="Account" right={isAdmin ? <Badge label="Admin" tone="info" /> : <RoleBadge />}>
        <View style={styles.account}>
          <View style={[styles.avatar, { backgroundColor: theme.accentSoft }]}>
            <ThemedText type="subtitle" style={{ color: theme.accent }}>{(profile?.name?.trim() || 'S').slice(0, 1).toUpperCase()}</ThemedText>
          </View>
          <View style={styles.flexOne}>
            <ThemedText type="default" style={styles.accountName}>{profile?.name ?? 'SmartAqua user'}</ThemedText>
            <Muted>{profile?.email ?? ''}</Muted>
          </View>
        </View>
        <Row label="Organization" value={active?.org.name ?? (isAdmin ? 'Platform administrator' : 'None yet')} />
        {usingEmulators ? <Badge label="Emulator build (demo data)" tone="warning" /> : null}
      </Card>
      {!isAdmin ? <NotificationSettings /> : (
        <Card title="Notifications"><Muted>Aquarium push alerts are available for owners and assigned caretakers. Sign in with your aquarium user account to turn them on.</Muted></Card>
      )}
      <MfaSettings />
      <Button label="Sign out" variant="secondary" onPress={() => void signOut().then(() => router.replace('/login'))} />
    </Screen>
  );
}

function NotificationSettings() {
  const theme = useTheme();
  const data = useMobileData(false);
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [enabledHere, setEnabledHere] = useState(false);
  const [availability, setAvailability] = useState<PushAvailability | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let request = 0;
    void loadNotificationPrefs().then(setPrefs).catch(() => undefined);
    const refresh = async () => {
      const currentRequest = ++request;
      try {
        const next = await pushAvailability();
        const enabled = next.available ? await pushEnabledHere() : false;
        if (cancelled || currentRequest !== request) return;
        setAvailability(next);
        setEnabledHere(enabled);
      } catch {
        if (!cancelled && currentRequest === request) setMessage({ text: 'Push registration could not be checked. Please reopen Settings and try again.', tone: 'danger' });
      }
    };
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => { cancelled = true; subscription.remove(); };
  }, []);

  const save = useCallback(async (next: NotificationPrefs) => {
    setPrefs(next);
    try {
      await saveNotificationPrefs(next);
      setMessage({ text: 'Preferences saved.', tone: 'success' });
    } catch {
      setMessage({ text: 'Preferences could not be saved.', tone: 'danger' });
    }
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await enablePush();
      setEnabledHere(true);
      setMessage({ text: usingEmulators ? 'Alerts turned on (emulator: deliveries go to the emulator outbox).' : 'Alerts turned on for this phone.', tone: 'success' });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Alerts could not be turned on.', tone: 'danger' });
    } finally {
      void pushAvailability().then(setAvailability).catch(() => undefined);
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await disablePush();
      setEnabledHere(false);
      setMessage({ text: 'This phone will no longer receive alerts.', tone: 'success' });
    } catch {
      setMessage({ text: 'Registration could not be removed. Please try again.', tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Notifications">
      <View style={styles.account}>
        <View style={[styles.notificationIcon, { backgroundColor: theme.accentSoft }]}><AppIcon name="bell" /></View>
        <View style={styles.flexOne}>
          <ThemedText type="smallBold">Push alerts on this phone</ThemedText>
          <Muted>Get updates even when the app is in the background.</Muted>
        </View>
      </View>
      <Message text={message?.text ?? ''} tone={message?.tone ?? 'info'} />
      {availability && !availability.available ? <Muted>{PUSH_UNAVAILABLE_TEXT[availability.reason]}</Muted> : null}
      {enabledHere ? (
        <View style={styles.gap}>
          <Badge label="Alerts on for this phone" tone="success" />
          <Button label="Turn off on this phone" variant="ghost" compact busy={busy} onPress={() => void turnOff()} />
        </View>
      ) : (
        <Button label="Turn on alerts" testID="turn-on-alerts" busy={busy} disabled={!availability?.available} onPress={() => void turnOn()} />
      )}
      {availability && !availability.available && availability.reason === 'denied' ? (
        <Button label="Open phone settings" testID="open-notification-settings" variant="secondary" onPress={() => {
          void Linking.openSettings().catch(() => setMessage({ text: 'Open Android Settings → Apps → SmartAqua Pro → Notifications, then allow notifications.', tone: 'danger' }));
        }} />
      ) : null}
      <DisclosureCard title="Alert preferences" summary="Severity, reminders and muted aquariums" inset>
      <ThemedText type="smallBold">Minimum severity</ThemedText>
      <Choice
        options={[{ value: 'warning', label: 'Warning and critical' }, { value: 'critical', label: 'Critical only' }]}
        value={prefs.minSeverity}
        onChange={(minSeverity) => void save({ ...prefs, minSeverity })}
      />
      <ToggleRow label="Device offline and power interruptions" value={prefs.deviceAlerts} onChange={(deviceAlerts) => void save({ ...prefs, deviceAlerts })} color={theme.accent} />
      <ToggleRow label="Cleaning reminders" value={prefs.cleaningReminders} onChange={(cleaningReminders) => void save({ ...prefs, cleaningReminders })} color={theme.accent} />
      {data.aquariums.length ? <ThemedText type="smallBold">Mute a tank</ThemedText> : null}
      {data.aquariums.map((aquarium) => (
        <ToggleRow
          key={aquarium.id}
          label={`Mute ${aquarium.name}`}
          value={prefs.mutedAquariumIds.includes(aquarium.id)}
          color={theme.warning}
          onChange={(muted) => void save({
            ...prefs,
            mutedAquariumIds: muted ? [...prefs.mutedAquariumIds, aquarium.id] : prefs.mutedAquariumIds.filter((id) => id !== aquarium.id),
          })}
        />
      ))}
      <Muted>The same preferences apply on the web. Alerts always stay visible in the app.</Muted>
      </DisclosureCard>
    </Card>
  );
}

function ToggleRow({ label, value, onChange, color }: { label: string; value: boolean; onChange: (value: boolean) => void; color: string }) {
  return (
    <View style={styles.toggle}>
      <ThemedText type="small" style={styles.flexOne}>{label}</ThemedText>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: color }} />
    </View>
  );
}

/** Optional TOTP enrollment, matching the web's MfaSettings (authenticator app; no SMS). */
function MfaSettings() {
  const [factors, setFactors] = useState<EnrolledFactor[]>(() => currentUserFactors());
  const [secret, setSecret] = useState<{ secret: TotpSecretLike; otpauthUrl: string; secretKey: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  if (!mfaEnabled) {
    return <Card title="Two-step verification"><Muted>Two-step verification is not enabled for this project yet.</Muted></Card>;
  }
  const user = auth?.currentUser;
  const enrolled = hasTotpFactor(factors);

  const start = async () => {
    if (!user) return;
    setBusy(true);
    setMessage(null);
    try {
      setSecret(await mfaFlows.startEnrollment(user, user.email ?? 'SmartAqua user'));
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Could not start enrollment.', tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!user || !secret) return;
    setBusy(true);
    try {
      setFactors(await mfaFlows.finishEnrollment(user, secret.secret, code));
      setSecret(null);
      setCode('');
      setMessage({ text: 'Two-step verification is on. You will be asked for a code when you sign in.', tone: 'success' });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'The code was not accepted.', tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Two-step verification" right={enrolled ? <Badge label="On" tone="success" /> : <Badge label="Off" tone="neutral" />}>
      {mfaMockMode ? <Badge label="Emulator mock: code 123456" tone="warning" /> : null}
      <Message text={message?.text ?? ''} tone={message?.tone ?? 'success'} />
      {enrolled ? (
        <>
          <Muted>An authenticator app protects this account.</Muted>
          {factors.filter((factor) => factor.factorId === 'totp').map((factor) => (
            <Button key={factor.uid} label={`Remove ${factor.displayName ?? 'authenticator'}`} variant="secondary" compact busy={busy} onPress={() => {
              if (!user) return;
              setBusy(true);
              void mfaFlows.unenroll(user, factor.uid).then(setFactors).finally(() => setBusy(false));
            }} />
          ))}
        </>
      ) : secret ? (
        <>
          <Muted>Add SmartAqua Pro to your authenticator app, then enter the 6-digit code it shows.</Muted>
          <Button label="Open in authenticator app" variant="secondary" compact onPress={() => void Linking.openURL(secret.otpauthUrl).catch(() => undefined)} />
          <Muted>Or type this key:</Muted>
          <ThemedText type="code" selectable>{secret.secretKey}</ThemedText>
          <Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={7} testID="mfa-enroll-code" />
          <Button label="Turn on" busy={busy} onPress={() => void finish()} />
        </>
      ) : (
        <>
          <Muted>Optional: ask for a code from an authenticator app at sign-in.</Muted>
          <Button label="Set up an authenticator app" variant="secondary" busy={busy} onPress={() => void start()} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 52 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  notificationIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  accountName: { fontWeight: '600' },
  flexOne: { flex: 1 },
  gap: { gap: Spacing.two },
});
