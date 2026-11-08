import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, Loading, Message, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { savePendingInvite } from '@/services/org-context';
import { parseInviteToken } from '@/utils/invite-link';

/**
 * smartaqua://invite/<token> (and smartaquamobile://invite/<token>). The token
 * is kept in AsyncStorage through sign-up and email verification, then the
 * accept screen calls acceptInvite. The server checks the invited email.
 */
export default function InviteLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { user, emailAccessAllowed, loading } = useAuth();
  const parsed = typeof token === 'string' ? parseInviteToken(token) : null;
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!parsed) return;
    void savePendingInvite(parsed).then(() => setSaved(true));
  }, [parsed]);

  useEffect(() => {
    if (saved && !loading && user && emailAccessAllowed) router.replace('/accept-invite');
  }, [emailAccessAllowed, loading, router, saved, user]);

  if (!parsed) {
    return <Screen title="Invite"><Message text="This invite link is not valid. Ask the owner to send a new one." tone="danger" /></Screen>;
  }
  if (!saved || loading) return <Screen title="Invite"><Loading label="Opening your invite…" /></Screen>;
  if (user && !emailAccessAllowed) {
    return (
      <Screen title="Invite">
        <Card><Muted>Verify your email first. The invite is saved and opens right after.</Muted>
          <Button label="Continue" onPress={() => router.replace('/verify-email')} />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen title="You’ve been invited" eyebrow="SMARTAQUA PRO">
      <Card>
        <Muted>An owner invited you to look after their aquariums. Sign in, or create an account with the email address the invite was sent to. The invite is kept until you finish.</Muted>
        <Button label="Create an account" testID="invite-signup" onPress={() => router.replace('/signup')} />
        <Button label="I already have an account" variant="secondary" testID="invite-login" onPress={() => router.replace('/login')} />
      </Card>
    </Screen>
  );
}
