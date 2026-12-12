import { useState } from 'react';

import { Button, Card, Field, Message, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { newPasswordError, PASSWORD_RULE_HINT } from '@/utils/passwordRules';

/** The only screen an account on a temporary password can reach. */
export function ChangePasswordScreen() {
  const { changePassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const invalid = newPasswordError(password, confirm);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await changePassword(password);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'The password could not be changed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Change your password">
      <Card>
        <Muted>Replace your temporary password before using SmartAqua Pro.</Muted>
        <Field label="New password" hint={PASSWORD_RULE_HINT} testID="change-password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
        <Field label="Confirm new password" testID="change-password-confirm" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
        <Message text={error} tone="danger" />
        <Button label="Change password" testID="change-password-submit" busy={busy} disabled={busy} onPress={() => void submit()} />
        <Button label="Sign out" variant="ghost" disabled={busy} onPress={() => void signOut()} />
      </Card>
    </Screen>
  );
}
