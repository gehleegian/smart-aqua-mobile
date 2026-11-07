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
import type { UserProfile } from '@/types/domain';

type AuthContextValue = {
  firebaseError: string;
  loading: boolean;
  user: User | null;
  emailVerified: boolean;
  emailAccessAllowed: boolean;
  verificationError: string;
  profile: UserProfile | null;
  signIn: (email: string, password: string) => Promise<UserProfile | null>;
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
        setLoading(false);
        return;
      }

      // Clear the previous session before resolving this account's trusted
      // policy so an account switch cannot briefly reuse stale access state.
      setLoading(true);
      setEmailAccessAllowed(false);
      setVerificationError('');
      setProfile(null);

      void hasProtectedEmailAccess(nextUser)
        .then(async (allowed) => {
          if (firebaseAuth.currentUser?.uid !== nextUser.uid) return;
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
      signIn: async (email, password) => {
        const nextProfile = await signInUser(email, password);
        setProfile(nextProfile);
        return nextProfile;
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
      signOut: signOutUser,
    }),
    [emailAccessAllowed, emailVerified, loading, profile, user, verificationError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
