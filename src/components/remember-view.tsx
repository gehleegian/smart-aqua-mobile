import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { readPendingInvite, useOrg } from '@/services/org-context';
import { readView, saveView } from '@/services/last-view';

/** Only navigation hints. No auth, invite tokens, forms, commands or readings persisted. */
export function RememberView() {
  const { user, profile, emailAccessAllowed } = useAuth();
  const org = useOrg();
  const path = usePathname();
  const router = useRouter();
  const admin = profile?.role === 'Admin';
  const ready = Boolean(user && profile && emailAccessAllowed && (admin || org.loaded));
  const scope = `${user?.uid}:${org.active?.orgId ?? 'platform'}:${org.role ?? profile?.role}`;
  const [initialized, setInitialized] = useState('');
  useEffect(() => {
    if (!ready || initialized === scope) return;
    let active = true;
    void Promise.all([readView(scope, admin), readPendingInvite()]).then(([saved, pending]) => {
      if (!active) return;
      // Explicit invitation/deep-link destinations always win over saved navigation.
      if (!pending && saved && (path === '/' || path === '/dashboard') && path !== saved) {
        router.replace(saved as never);
        return; // Wait for the restored pathname before enabling persistence.
      }
      setInitialized(scope);
    });
    return () => { active = false; };
  }, [ready, initialized, scope, admin, path, router]);
  useEffect(() => {
    if (ready && initialized === scope) void saveView(scope, path, admin);
  }, [ready, initialized, scope, path, admin]);
  return null;
}
