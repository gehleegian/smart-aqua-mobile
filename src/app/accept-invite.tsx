import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, Loading, Message, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { clearPendingInvite, readPendingInvite, setActiveOrg } from '@/services/org-context';
import { acceptInvite, refreshOrgContext } from '@/services/org-service';

/** Shown after sign-in when an invite link was opened (same as the web's AcceptInvite). */
export default function AcceptInviteScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState<Awaited<ReturnType<typeof acceptInvite>> | null>(null);

  useEffect(() => {
    void readPendingInvite().then(setToken);
  }, []);

  const accept = async () => {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const result = accepted ?? await acceptInvite(token);
      setAccepted(result);
      if (!user) throw new Error('Sign in again to finish opening your invited aquariums.');
      await refreshOrgContext(user.uid);
      setActiveOrg(result.orgId);
      await clearPendingInvite();
      const aquariumId = result.aquariumIds[0];
      router.replace(aquariumId ? `/tank/${aquariumId}` : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The invite could not be accepted.');
    } finally {
      setBusy(false);
    }
  };

  if (token === undefined) return <Screen title="Invite"><Loading label="Loading invite…" /></Screen>;
  if (!token) {
    return (
      <Screen title="Invite" back>
        <Card>
          <Muted>No invite is waiting. Open the invite link the owner sent you.</Muted>
          <Button label="Go to my tanks" variant="secondary" onPress={() => router.replace('/dashboard')} />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen title="You’ve been invited as a caretaker" eyebrow="INVITE">
      <Card>
        <Muted>
          Accepting gives {user?.email ?? 'this account'} access to the tanks the owner chose. You’ll be able to monitor them, send device commands and act on recommendations.
        </Muted>
        <Message text={error} tone="danger" />
        <Button label="Accept invite" testID="accept-invite" busy={busy} onPress={() => void accept()} />
        <Button label="Not now" variant="ghost" disabled={busy} onPress={() => void clearPendingInvite().then(() => router.replace('/dashboard'))} />
      </Card>
    </Screen>
  );
}
