import { httpsCallable } from 'firebase/functions';

import { functions } from '@/firebase';

// Web repo callable (feat/branded-emails): requestPasswordReset({ email }) in
// asia-southeast1 (region set in src/firebase.native.ts). The server answers the
// same way whether or not an account exists, so a successful call always shows one message.
export const PASSWORD_RESET_SENT_MESSAGE =
  'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.';
export const PASSWORD_RESET_INVALID_EMAIL = 'Enter a valid email address.';
export const PASSWORD_RESET_NETWORK_ERROR = 'Could not reach SmartAqua Pro. Check your connection and try again.';
export const PASSWORD_RESET_UNAVAILABLE = 'Service unavailable, please try again later.';

export type PasswordResetResult = { ok: true; message: string } | { ok: false; error: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NETWORK_CODES = new Set([
  'functions/unavailable',
  'functions/deadline-exceeded',
  'unavailable',
  'deadline-exceeded',
  'auth/network-request-failed',
]);

export function isValidResetEmail(email: string) {
  return EMAIL_PATTERN.test(email.trim());
}

export async function requestPasswordReset(rawEmail: string): Promise<PasswordResetResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!isValidResetEmail(email)) return { ok: false, error: PASSWORD_RESET_INVALID_EMAIL };
  if (!functions) return { ok: false, error: PASSWORD_RESET_NETWORK_ERROR };
  try {
    await httpsCallable<{ email: string }, unknown>(functions, 'requestPasswordReset')({ email });
  } catch (error) {
    const code = String((error as { code?: unknown })?.code ?? '');
    if (code === 'functions/invalid-argument' || code === 'invalid-argument') {
      return { ok: false, error: PASSWORD_RESET_INVALID_EMAIL };
    }
    if (NETWORK_CODES.has(code) || (error instanceof TypeError && /network/i.test(error.message))) {
      return { ok: false, error: PASSWORD_RESET_NETWORK_ERROR };
    }
    // not-found (callable not deployed), internal, or any other failure: the
    // generic success message is only shown when the callable returned OK.
    return { ok: false, error: PASSWORD_RESET_UNAVAILABLE };
  }
  return { ok: true, message: PASSWORD_RESET_SENT_MESSAGE };
}
