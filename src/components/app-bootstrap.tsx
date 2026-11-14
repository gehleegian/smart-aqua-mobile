import type * as NotificationTypes from 'expo-notifications';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { clearOrgContext } from '@/services/org-context';
import { refreshOrgContext } from '@/services/org-service';
import { refreshPushToken, routeForNotificationData } from '@/services/push-service';

/**
 * After sign-in: load the user's organizations (memberships) and refresh the
 * push token if alerts were already turned on here (never prompts). Tapping a
 * notification opens the tank it is about.
 */
export function AppBootstrap() {
  const router = useRouter();
  const { profile, user, emailAccessAllowed, loading } = useAuth();
  const handledLaunch = useRef(false);
  const uid = user?.uid ?? null;
  const isMember = Boolean(profile) && profile?.role !== 'Admin' && emailAccessAllowed;

  useEffect(() => {
    if (!uid) {
      if (!loading) clearOrgContext();
      return;
    }
    if (!isMember) return;
    void refreshOrgContext(uid).catch((error) => console.warn('Memberships could not be loaded', error));
    void refreshPushToken().catch(() => undefined);
    const refresh = () => { void refreshPushToken().catch(() => undefined); };
    let cancelled = false;
    let tokenSubscription: { remove(): void } | undefined;
    if (Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient') {
      void import('expo-notifications').then((Notifications) => {
        if (!cancelled) tokenSubscription = Notifications.addPushTokenListener((token) => {
          if (!cancelled && token.type === 'android' && typeof token.data === 'string') {
            void refreshPushToken(token.data).catch(() => undefined);
          }
        });
      }).catch(() => undefined);
    }
    const appSubscription = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => {
      cancelled = true;
      tokenSubscription?.remove();
      appSubscription.remove();
    };
  }, [isMember, uid, loading]);

  useEffect(() => {
    if (Constants.executionEnvironment === 'storeClient' || Platform.OS === 'web') return;
    let cancelled = false;
    let subscription: { remove(): void } | undefined;
    const open = (response: NotificationTypes.NotificationResponse | null) => {
      if (cancelled) return;
      const route = routeForNotificationData(response?.notification.request.content.data);
      if (route) router.push(route as never);
    };
    void import('expo-notifications').then((Notifications) => {
      if (cancelled) return;
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true,
          shouldPlaySound: true, shouldSetBadge: false }),
      });
      if (!handledLaunch.current) {
        handledLaunch.current = true;
        void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
      }
      subscription = Notifications.addNotificationResponseReceivedListener(open);
    }).catch(() => undefined);
    return () => { cancelled = true; subscription?.remove(); };
  }, [router]);

  return null;
}
