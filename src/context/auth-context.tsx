import { onIdTokenChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { auth, firebaseConfigurationError } from '@/firebase';
import {
  getCurrentUserProfile,
  hasProtectedEmailAccess,
  refreshEmailVerification,
  registerUser,
  resendVerificationEmail,
  signInUser,
  signOutUser,
  subscribeToCurrentUserProfile,
  VERIFICATION_POLICY_UNAVAILABLE_MESSAGE,
} from '@/services/firebase-service';
import { changeTempPassword, recordAuthEvent, requiresPasswordChange } from '@/services/account-service';
import type { UserProfile } from '@/types/domain';

type AuthContextValue = {
  firebaseError: string;
  loading: boolean;
  user: User | null;
  emailVerified: boolean;
  emailAccessAllowed: boolean;
  verificationError: string;
  profile: UserProfile | null;
  mustChangePassword: boolean;
  /** Shown once on the login screen (for example after a password change). */
  notice: string;
  signIn: (email: string, password: string) => Promise<(UserProfile & { mustChangePassword?: boolean }) | null>;
  changePassword: (newPassword: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(Boolean(auth));
  const [user, setUser] = useState<User | null>(auth?.currentUser || null);
  const [emailVerified, setEmailVerified] = useState(Boolean(auth?.currentUser?.emailVerified));
  const [emailAccessAllowed, setEmailAccessAllowed] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!auth) {
      return undefined;
    }
    const firebaseAuth = auth;

    return onIdTokenChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      if (!nextUser) {
        setEmailAccessAllowed(false);
        setVerificationError('');
        setProfile(null);
        setMustChangePassword(false);
        setLoading(false);
        return;
      }

      // Clear the previous session before resolving this account's trusted
      // policy so an account switch cannot briefly reuse stale access state.
      setLoading(true);
      setEmailAccessAllowed(false);
      setVerificationError('');
      setProfile(null);

      void Promise.all([hasProtectedEmailAccess(nextUser), requiresPasswordChange(nextUser)])
        .then(async ([allowed, passwordPending]) => {
          if (firebaseAuth.currentUser?.uid !== nextUser.uid) return;
          setMustChangePassword(passwordPending);
          setEmailAccessAllowed(allowed);
          setProfile(allowed ? await getCurrentUserProfile(nextUser) : null);
        })
        .catch(() => {
          if (firebaseAuth.currentUser?.uid !== nextUser.uid) return;
          setEmailAccessAllowed(false);
          setVerificationError(VERIFICATION_POLICY_UNAVAILABLE_MESSAGE);
          setProfile(null);
        })
        .finally(() => {
          if (firebaseAuth.currentUser?.uid === nextUser.uid) {
            setLoading(false);
          }
        });
    });
  }, []);

  useEffect(() => {
    if (!user || !emailAccessAllowed) {
      return undefined;
    }

    return subscribeToCurrentUserProfile(
      user,
      (nextProfile) => {
        if (!nextProfile) {
          void signOutUser();
          return;
        }

        setProfile(nextProfile);
      },
      () => {
        setProfile(null);
        void signOutUser();
      },
      (profileError) => {
        console.error('User profile subscription failed:', profileError);
      }
    );
  }, [emailAccessAllowed, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseError: firebaseConfigurationError,
      loading,
      user,
      emailVerified,
      emailAccessAllowed,
      verificationError,
      profile,
      mustChangePassword,
      notice,
      signIn: async (email, password) => {
        setNotice('');
        const nextProfile = await signInUser(email, password);
        const passwordPending = await requiresPasswordChange(auth?.currentUser);
        setMustChangePassword(passwordPending);
        setProfile(nextProfile);
        if (passwordPending) return nextProfile && { ...nextProfile, mustChangePassword: true };
        if (nextProfile) void recordAuthEvent('login');
        return nextProfile;
      },
      changePassword: async (newPassword) => {
        const email = auth?.currentUser?.email ?? '';
        await changeTempPassword(newPassword);
        // The server revoked the session: sign in again with the new password.
        try {
          const nextProfile = await signInUser(email, newPassword);
          setMustChangePassword(false);
          setProfile(nextProfile);
          void recordAuthEvent('login');
        } catch {
          setNotice('Password changed. Sign in with your new password.');
          await signOutUser();
        }
      },
      signUp: registerUser,
      resendVerification: resendVerificationEmail,
      refreshVerification: async () => {
        const allowed = await refreshEmailVerification();
        setEmailVerified(Boolean(auth?.currentUser?.emailVerified));
        setEmailAccessAllowed(allowed);
        if (allowed && auth?.currentUser) {
          setProfile(await getCurrentUserProfile(auth.currentUser));
        }
        return allowed;
      },
      signOut: async () => {
        await recordAuthEvent('logout');
        await signOutUser();
      },
    }),
    [emailAccessAllowed, emailVerified, loading, mustChangePassword, notice, profile, user, verificationError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
