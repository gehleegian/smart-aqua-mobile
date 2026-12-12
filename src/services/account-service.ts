import type { User } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';

import { auth, functions } from '@/firebase';

/** The custom claim the rules and callables block on (web repo tempAccounts.ts). */
export async function requiresPasswordChange(user: User | null | undefined) {
  try {
    return (await user?.getIdTokenResult())?.claims?.mustChangePassword === true;
  } catch {
    return false;
  }
}

/** Activity log. Best effort: a failed log never blocks sign-in or sign-out. */
export async function recordAuthEvent(type: 'login' | 'logout') {
  try {
    if (!auth?.currentUser || !functions) return;
    await httpsCallable(functions, 'recordAuthEvent', { timeout: 5000 })({ type });
  } catch {
    // Ignored on purpose.
  }
}

export const CHANGE_PASSWORD_STALE =
  'Your sign-in is too old or your temporary password has expired. Sign out and sign in again, or ask your owner to resend it.';
export const CHANGE_PASSWORD_NETWORK = 'Could not reach SmartAqua Pro. Check your connection and try again.';

/** Replaces the temporary password. The server then revokes the session. */
export async function changeTempPassword(newPassword: string) {
  if (!functions) throw new Error(CHANGE_PASSWORD_NETWORK);
  try {
    await httpsCallable(functions, 'changeTempPassword')({ newPassword });
  } catch (error) {
    const code = String((error as { code?: unknown })?.code ?? '').replace('functions/', '');
    const message = error instanceof Error ? error.message : '';
    if (code === 'failed-precondition' || code === 'unauthenticated') throw new Error(CHANGE_PASSWORD_STALE);
    if (code === 'invalid-argument' && message) throw new Error(message);
    if (code === 'unavailable' || code === 'deadline-exceeded' || /network/i.test(message)) {
      throw new Error(CHANGE_PASSWORD_NETWORK);
    }
    throw new Error('The password could not be changed. Try again.');
  }
}
