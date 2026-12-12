// Per-user inbox (notifications/{id}), written only by the web repo's functions.
// The recipient may change only read/readAt (firestore.rules).
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch } from 'firebase/firestore';

import { db } from '@/firebase';

export type InboxNotification = {
  id: string;
  recipientUid: string;
  type: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'critical';
  link: { page: string; aquariumId?: string };
  sourceAlertId: string | null;
  read: boolean;
  readAt: number | null;
  createdAt: number;
};

export function mapNotification(id: string, data: Record<string, unknown>): InboxNotification {
  const link = (data.link ?? {}) as Record<string, unknown>;
  return {
    id,
    recipientUid: String(data.recipientUid ?? ''),
    type: typeof data.type === 'string' ? data.type : 'activity',
    title: String(data.title ?? ''),
    body: String(data.body ?? ''),
    severity: data.severity === 'critical' || data.severity === 'warning' ? data.severity : 'info',
    link: {
      page: typeof link.page === 'string' ? link.page : 'dashboard',
      ...(typeof link.aquariumId === 'string' ? { aquariumId: link.aquariumId } : {}),
    },
    sourceAlertId: typeof data.sourceAlertId === 'string' ? data.sourceAlertId : null,
    read: data.read === true,
    readAt: typeof data.readAt === 'number' ? data.readAt : null,
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
  };
}

/** Newest first, live. */
export function subscribeToNotifications(
  uid: string,
  max: number,
  onChange: (items: InboxNotification[]) => void,
  onError?: (error: Error) => void
) {
  if (!db) return () => undefined;
  return onSnapshot(
    query(collection(db, 'notifications'), where('recipientUid', '==', uid), orderBy('createdAt', 'desc'), limit(max)),
    (snapshot) => onChange(snapshot.docs.map((entry) => mapNotification(entry.id, entry.data()))),
    (error) => onError?.(error)
  );
}

export const UNREAD_CAP = 99;

export function subscribeToUnreadCount(uid: string, onChange: (count: number) => void) {
  if (!db) return () => undefined;
  return onSnapshot(
    query(collection(db, 'notifications'), where('recipientUid', '==', uid), where('read', '==', false), limit(UNREAD_CAP + 1)),
    (snapshot) => onChange(snapshot.size),
    (error) => console.warn('Unread count unavailable.', error)
  );
}

export async function setNotificationRead(id: string, read: boolean) {
  if (!db) return;
  await updateDoc(doc(db, 'notifications', id), { read, readAt: read ? Date.now() : null });
}

export async function markAllNotificationsRead(uid: string) {
  if (!db) return;
  for (;;) {
    const snapshot = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', uid), where('read', '==', false), limit(400)));
    if (snapshot.empty) return;
    const batch = writeBatch(db);
    const now = Date.now();
    snapshot.docs.forEach((entry) => batch.update(entry.ref, { read: true, readAt: now }));
    await batch.commit();
    if (snapshot.size < 400) return;
  }
}
