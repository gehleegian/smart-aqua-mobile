import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { ChangePasswordScreen } from '@/components/change-password-screen';
import { RememberView } from '@/components/remember-view';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';

/** The app's screens, replaced entirely while a temporary password is in use. */
export function AppNavigator() {
  const colors = useTheme();
  const router = useRouter();
  const { mustChangePassword, user } = useAuth();
  const wasPending = useRef(false);

  useEffect(() => {
    if (mustChangePassword) {
      wasPending.current = true;
    } else if (wasPending.current) {
      wasPending.current = false;
      router.replace(user ? '/dashboard' : '/login');
    }
  }, [mustChangePassword, user, router]);

  if (mustChangePassword) return <ChangePasswordScreen />;

  return (
    <>
      <RememberView />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </>
  );
}
