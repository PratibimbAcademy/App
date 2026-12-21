import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  type ConfirmationResult,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ADMIN_BOOTSTRAP_EMAIL } from '../lib/constants';
import { auth } from '../lib/firebase';
import { checkIsAdminMarker, fetchUserProfile, upsertUserProfile } from '../lib/firestoreService';
import { syncStudentLoginToSheets, syncStudentProfileToSheets } from '../lib/sheetsSync';
import type { UserProfile } from '../types';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isEmailPasswordUser: boolean;
  needsEmailVerification: boolean;
  isStudentSignedIn: boolean;
  refreshProfile: () => Promise<void>;
  registerStudentWithEmail: (input: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }) => Promise<{ needsVerification: boolean }>;
  signInStudentWithEmail: (
    email: string,
    password: string,
  ) => Promise<{ needsVerification: boolean }>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendPhoneOtp: (phoneNumber: string, containerId: string) => Promise<ConfirmationResult>;
  verifyPhoneOtp: (confirmation: ConfirmationResult, otp: string, studentName?: string) => Promise<void>;
  signInAdminWithGoogle: () => Promise<boolean>;
  signInAdminWithEmail: (email: string, password: string) => Promise<boolean>;
  saveProfile: (name: string, examGoal: string, phone?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

declare global {
  interface Window {
    pratibimbRecaptcha?: RecaptchaVerifier;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const resolveUserState = useCallback(async (firebaseUser: User | null) => {
    setUser(firebaseUser);
    if (!firebaseUser) {
      setProfile(null);
      setIsAdmin(false);
      setAuthReady(true);
      return;
    }

    const emailMatchesAdmin =
      firebaseUser.emailVerified === true &&
      (firebaseUser.email ?? '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

    const markerExists = emailMatchesAdmin ? true : await checkIsAdminMarker(firebaseUser.uid);
    setIsAdmin(emailMatchesAdmin || markerExists);

    try {
      const existingProfile = await fetchUserProfile(firebaseUser.uid);
      setProfile(existingProfile);
    } catch {
      setProfile(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      void resolveUserState(u);
    });
    return unsubscribe;
  }, [resolveUserState]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    const updated = await fetchUserProfile(auth.currentUser.uid);
    setProfile(updated);
  }, []);

  const sendPhoneOtp = useCallback(async (phoneNumber: string, containerId: string) => {
    const clean = phoneNumber.replace(/[^\d+]/g, '');
    const formatted = clean.startsWith('+') ? clean : `+91${clean.replace(/^0+/, '')}`;
    if (window.pratibimbRecaptcha) {
      try {
        window.pratibimbRecaptcha.clear();
      } catch {
        // Ignore clear errors from detached nodes
      }
      window.pratibimbRecaptcha = undefined;
    }
    const verifier = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
    });
    window.pratibimbRecaptcha = verifier;
    return signInWithPhoneNumber(auth, formatted, verifier);
  }, []);

  const verifyPhoneOtp = useCallback(
    async (confirmation: ConfirmationResult, otp: string, studentName?: string) => {
      const credential = await confirmation.confirm(otp.trim());
      const firebaseUser = credential.user;
      const existing = await fetchUserProfile(firebaseUser.uid);
      if (!existing) {
        await upsertUserProfile(
          firebaseUser.uid,
          {
            name: studentName?.trim() || 'Student',
            phone: firebaseUser.phoneNumber || '',
            email: firebaseUser.email || '',
            examGoal: '',
          },
          true,
        );
      } else if (studentName?.trim() && existing.name === 'Student') {
        await upsertUserProfile(
          firebaseUser.uid,
          {
            name: studentName.trim(),
            examGoal: existing.examGoal || '',
          },
          false,
        );
      }
      await resolveUserState(firebaseUser);
      if (!existing) {
        void syncStudentProfileToSheets(true);
      }
      void syncStudentLoginToSheets();
    },
    [resolveUserState],
  );

  const registerStudentWithEmail = useCallback(
    async (input: { name: string; phone: string; email: string; password: string }) => {
      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const digits = input.phone.replace(/\D/g, '');
      const cleanPhone = input.phone.trim().startsWith('+')
        ? `+${digits}`
        : digits.length === 10
          ? `+91${digits}`
          : input.phone.trim();

      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
      const firebaseUser = credential.user;

      if (cleanName) {
        try {
          await updateProfile(firebaseUser, { displayName: cleanName });
        } catch {
          // Non-fatal; Firestore profile stores the authoritative name
        }
      }

      await upsertUserProfile(
        firebaseUser.uid,
        {
          name: cleanName || 'Student',
          phone: cleanPhone,
          email: cleanEmail,
          examGoal: '',
        },
        true,
      );

      // Uses Firebase's built-in email verification template (no SMTP keys or secrets in code)
      await sendEmailVerification(firebaseUser);
      await resolveUserState(firebaseUser);
      void syncStudentProfileToSheets(true);
      return { needsVerification: !firebaseUser.emailVerified };
    },
    [resolveUserState],
  );

  const signInStudentWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await result.user.reload();
      const freshUser = auth.currentUser || result.user;
      if (freshUser.emailVerified) {
        await freshUser.getIdToken(true);
        const existing = await fetchUserProfile(freshUser.uid);
        if (!existing) {
          await upsertUserProfile(
            freshUser.uid,
            {
              name: freshUser.displayName || 'Student',
              phone: freshUser.phoneNumber || '',
              email: freshUser.email || email.trim().toLowerCase(),
              examGoal: '',
            },
            true,
          );
        }
      }
      await resolveUserState(freshUser);
      const isPasswordUser = freshUser.providerData.some((p) => p.providerId === 'password');
      const needsVerification = isPasswordUser && !freshUser.emailVerified;
      if (!needsVerification) {
        void syncStudentLoginToSheets();
      }
      return { needsVerification };
    },
    [resolveUserState],
  );

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('कृपया पहले लॉगिन करें।');
    }
    await current.reload();
    if (current.emailVerified) {
      await current.getIdToken(true);
      await resolveUserState(auth.currentUser || current);
      return;
    }
    await sendEmailVerification(current);
  }, [resolveUserState]);

  const refreshVerificationStatus = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    const fresh = auth.currentUser || current;
    if (fresh.emailVerified) {
      // Force token refresh so Firestore rules immediately see email_verified: true
      await fresh.getIdToken(true);
    }
    await resolveUserState(fresh);
    if (fresh.emailVerified) {
      void syncStudentLoginToSheets();
    }
    return fresh.emailVerified;
  }, [resolveUserState]);

  const signInAdminWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    const fbUser = result.user;
    const isVerifiedBootstrap =
      fbUser.emailVerified === true &&
      (fbUser.email ?? '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
    const marker = isVerifiedBootstrap ? true : await checkIsAdminMarker(fbUser.uid);
    await resolveUserState(fbUser);
    return isVerifiedBootstrap || marker;
  }, [resolveUserState]);

  const signInAdminWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      const fbUser = result.user;
      const isVerifiedBootstrap =
        fbUser.emailVerified === true &&
        (fbUser.email ?? '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
      const marker = isVerifiedBootstrap ? true : await checkIsAdminMarker(fbUser.uid);
      await resolveUserState(fbUser);
      return isVerifiedBootstrap || marker;
    },
    [resolveUserState],
  );

  const saveProfile = useCallback(
    async (name: string, examGoal: string, phone?: string) => {
      if (!auth.currentUser) throw new Error('Not signed in');
      const existing = await fetchUserProfile(auth.currentUser.uid);
      const cleanPhone =
        phone !== undefined ? phone.trim() : auth.currentUser.phoneNumber || '';
      if (!existing) {
        await upsertUserProfile(
          auth.currentUser.uid,
          {
            name,
            phone: cleanPhone,
            email: auth.currentUser.email || '',
            examGoal,
          },
          true,
        );
      } else {
        await upsertUserProfile(
          auth.currentUser.uid,
          {
            name,
            examGoal,
            phone: phone !== undefined ? cleanPhone : undefined,
          },
          false,
        );
      }
      await refreshProfile();
      void syncStudentProfileToSheets(false);
    },
    [refreshProfile],
  );

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const isEmailPasswordUser = Boolean(
    user?.providerData.some((p) => p.providerId === 'password'),
  );
  const needsEmailVerification = Boolean(
    user && !isAdmin && isEmailPasswordUser && !user.emailVerified,
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        isAdmin,
        isEmailPasswordUser,
        needsEmailVerification,
        isStudentSignedIn: Boolean(user) && !needsEmailVerification,
        refreshProfile,
        registerStudentWithEmail,
        signInStudentWithEmail,
        resendVerificationEmail,
        refreshVerificationStatus,
        sendPhoneOtp,
        verifyPhoneOtp,
        signInAdminWithGoogle,
        signInAdminWithEmail,
        saveProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
