// users/{uid}/notificationPrefs/default, read by the notification functions.
// Same document and defaults as the web's notificationPrefsService.
import { doc, getDoc, setDoc } from 'firebase/firestore';

import { auth, db } from '@/firebase';

export type NotificationPrefs = {
  minSeverity: 'warning' | 'critical';
  mutedAquariumIds: string[];
  deviceAlerts: boolean;
  cleaningReminders: boolean;
};

export const DEFAULT_PREFS: NotificationPrefs = { minSeverity: 'warning', mutedAquariumIds: [], deviceAlerts: true, cleaningReminders: true };

function prefsRef() {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db) throw new Error('You must be signed in.');
  return doc(db, 'users', uid, 'notificationPrefs', 'default');
}

export function readPrefs(data: Record<string, unknown> | undefined): NotificationPrefs {
  return {
    minSeverity: data?.minSeverity === 'critical' ? 'critical' : 'warning',
    mutedAquariumIds: Array.isArray(data?.mutedAquariumIds)
      ? (data.mutedAquariumIds as unknown[]).filter((id): id is string => typeof id === 'string')
      : [],
    deviceAlerts: data?.deviceAlerts !== false,
    cleaningReminders: data?.cleaningReminders !== false,
  };
}

export async function loadNotificationPrefs(): Promise<NotificationPrefs> {
  return readPrefs((await getDoc(prefsRef())).data());
}

export async function saveNotificationPrefs(prefs: NotificationPrefs) {
  await setDoc(prefsRef(), { ...prefs, mutedAquariumIds: [...new Set(prefs.mutedAquariumIds)].slice(0, 100), updatedAt: Date.now() });
}
