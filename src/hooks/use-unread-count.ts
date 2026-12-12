import { useEffect, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { subscribeToUnreadCount, UNREAD_CAP } from '@/services/inbox-service';

/** Live unread badge text for the Inbox tab; empty when there is nothing unread. */
export function useUnreadBadge() {
  const uid = useAuth().user?.uid ?? '';
  const [state, setState] = useState({ uid: '', count: 0 });

  useEffect(() => (uid ? subscribeToUnreadCount(uid, (count) => setState({ uid, count })) : undefined), [uid]);

  const count = state.uid === uid ? state.count : 0;
  if (!count) return '';
  return count > UNREAD_CAP ? `${UNREAD_CAP}+` : String(count);
}
