import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/context/auth-context';
import { clearOrgContext } from '@/services/org-context';
import { refreshOrgContext } from '@/services/org-service';
import { refreshPushToken, routeForNotificationData } from '@/services/push-service';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * After sign-in: load the user's organizations (memberships) and refresh the
 * push token if alerts were already turned on here (never prompts). Tapping a
 * notification opens the tank it is about.
 */
export function AppBootstrap() {
  const router = useRouter();
  const { profile, user, emailAccessAllowed } = useAuth();
  const handledLaunch = useRef(false);
  const uid = user?.uid ?? null;
  const isMember = Boolean(profile) && profile?.role !== 'Admin' && emailAccessAllowed;

  useEffect(() => {
    if (!uid) {
      clearOrgContext();
      return;
    }
    if (!isMember) return;
    void refreshOrgContext(uid).catch((error) => console.warn('Memberships could not be loaded', error));
    void refreshPushToken().catch(() => undefined);
  }, [isMember, uid]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const route = routeForNotificationData(response?.notification.request.content.data);
      if (route) router.push(route as never);
    };
    if (!handledLaunch.current) {
      handledLaunch.current = true;
      void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);

  return null;
}
