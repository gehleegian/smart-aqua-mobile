// Binds the shared TOTP flows (src/utils/mfa.ts, copied from the web) to the
// Firebase Auth SDK, like the web's mfaService.ts. Real TOTP needs Identity
// Platform with TOTP on the project; the Auth emulator cannot run it, so the
// emulator build can use the emulator-only mock (code 123456) for enrollment.
import {
  getMultiFactorResolver,
  multiFactor,
  TotpMultiFactorGenerator,
  type MultiFactorError,
  type TotpSecret,
  type User,
  type UserCredential,
} from 'firebase/auth';

import { auth } from '@/firebase';
import { usingEmulators } from '@/firebase-emulators';
import { createMfaFlows, isMfaFeatureEnabled, type EnrolledFactor, type MfaSdk } from '@/utils/mfa';
import { createMockMfaSdk } from '@/utils/mfa-mock';

export const mfaMockMode = usingEmulators && process.env.EXPO_PUBLIC_MFA_TOTP_MOCK === 'true';
export const mfaEnabled = mfaMockMode || isMfaFeatureEnabled(process.env.EXPO_PUBLIC_MFA_TOTP_ENABLED);

function factorsOf(user: User): EnrolledFactor[] {
  return multiFactor(user).enrolledFactors.map((factor) => ({
    uid: factor.uid,
    factorId: factor.factorId,
    displayName: factor.displayName ?? null,
    enrollmentTime: factor.enrollmentTime,
  }));
}

const firebaseSdk: MfaSdk<User, UserCredential> = {
  getSession: (user) => multiFactor(user).getSession(),
  generateSecret: (session) => TotpMultiFactorGenerator.generateSecret(session as Parameters<typeof TotpMultiFactorGenerator.generateSecret>[0]),
  assertionForEnrollment: (secret, code) => TotpMultiFactorGenerator.assertionForEnrollment(secret as TotpSecret, code),
  enroll: (user, assertion, displayName) => multiFactor(user).enroll(assertion as ReturnType<typeof TotpMultiFactorGenerator.assertionForEnrollment>, displayName),
  assertionForSignIn: (enrollmentId, code) => TotpMultiFactorGenerator.assertionForSignIn(enrollmentId, code),
  getResolver: (error) => {
    if (!auth) throw new Error('Firebase is not configured.');
    return getMultiFactorResolver(auth, error as MultiFactorError) as unknown as ReturnType<MfaSdk<User, UserCredential>['getResolver']>;
  },
  enrolledFactors: factorsOf,
  unenroll: (user, factorUid) => multiFactor(user).unenroll(factorUid),
};

// The mock keeps enrolled factors in memory for this app session only.
const memoryStore = new Map<string, string>();
const mockStore = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => void memoryStore.set(key, value),
};
const sdk = mfaMockMode ? (createMockMfaSdk<User>(mockStore) as unknown as MfaSdk<User, UserCredential>) : firebaseSdk;

export const mfaFlows = createMfaFlows(sdk);

export function currentUserFactors(): EnrolledFactor[] {
  return auth?.currentUser ? sdk.enrolledFactors(auth.currentUser) : [];
}
