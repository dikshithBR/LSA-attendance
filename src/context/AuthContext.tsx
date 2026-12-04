import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, type Timestamp } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { auth, db, googleProvider } from '../firebase';
import {
  handleFirestoreError,
  OperationType,
  parseFirestoreErrorMessage,
} from '../lib/firestoreError';
import {
  isPrimaryAdminEmail,
  syncUserProfileOnSignIn,
  type UserProfile,
  type UserRole,
} from '../lib/userService';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  profileLoading: boolean;
  authActionLoading: 'signin' | 'switch' | 'signout' | null;
  authError: string | null;
  isPrimaryAdmin: boolean;
  isAdmin: boolean;
  isCoach: boolean;
  isStaff: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  switchAccount: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as { code: unknown }).code);
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    if (code === 'auth/popup-blocked') {
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while connecting to Google Sign-In. Check your connection and try again.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized for Google Sign-In in Firebase Authentication settings.';
    }
  }
  return parseFirestoreErrorMessage(error);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authActionLoading, setAuthActionLoading] = useState<'signin' | 'switch' | 'signout' | null>(
    null,
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;
    let cancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (cancelled) {
        return;
      }

      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        syncedUidRef.current = null;
        setUserProfile(null);
        setProfileLoading(false);
        return;
      }

      setProfileLoading(true);
      setAuthError(null);

      try {
        if (syncedUidRef.current !== user.uid) {
          await syncUserProfileOnSignIn(user);
          syncedUidRef.current = user.uid;
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(parseFirestoreErrorMessage(error));
          setProfileLoading(false);
        }
        return;
      }

      if (cancelled) {
        return;
      }

      const profilePath = `users/${user.uid}`;
      unsubscribeProfile = onSnapshot(
        doc(db, 'users', user.uid),
        (snapshot) => {
          if (cancelled) {
            return;
          }
          if (snapshot.exists()) {
            const data = snapshot.data();
            setUserProfile({
              uid: String(data.uid ?? user.uid),
              email: String(data.email ?? user.email ?? ''),
              displayName: String(data.displayName ?? user.displayName ?? 'LSA Member'),
              photoURL: String(data.photoURL ?? ''),
              role: (data.role as UserRole) ?? 'member',
              createdAt: (data.createdAt as Timestamp | null) ?? null,
              lastLoginAt: (data.lastLoginAt as Timestamp | null) ?? null,
              updatedAt: (data.updatedAt as Timestamp | null) ?? null,
            });
          } else {
            setUserProfile(null);
          }
          setProfileLoading(false);
        },
        (error) => {
          if (cancelled) {
            return;
          }
          try {
            handleFirestoreError(error, OperationType.GET, profilePath);
          } catch (structuredErr) {
            setFatalError(structuredErr as Error);
          }
        },
      );
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading('signin');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message = mapFirebaseAuthError(error);
      if (message) {
        setAuthError(message);
      }
    } finally {
      setAuthActionLoading(null);
    }
  }, []);

  const switchAccount = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading('switch');
    const previousUid = auth.currentUser?.uid ?? null;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (credential.user && credential.user.uid === previousUid) {
        await syncUserProfileOnSignIn(credential.user);
      }
    } catch (error) {
      const message = mapFirebaseAuthError(error);
      if (message) {
        setAuthError(message);
      }
    } finally {
      setAuthActionLoading(null);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading('signout');
    try {
      await signOut(auth);
    } catch (error) {
      const message = mapFirebaseAuthError(error);
      if (message) {
        setAuthError(message);
      }
    } finally {
      setAuthActionLoading(null);
    }
  }, []);

  const verified = Boolean(firebaseUser?.emailVerified);
  const isPrimaryAdmin =
    verified && (isPrimaryAdminEmail(firebaseUser?.email) || userProfile?.role === 'primary_admin');
  const isAdmin = verified && (isPrimaryAdmin || userProfile?.role === 'admin');
  const isCoach = verified && !isAdmin && userProfile?.role === 'coach';
  const isStaff = isAdmin || isCoach;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        profileLoading,
        authActionLoading,
        authError,
        isPrimaryAdmin,
        isAdmin,
        isCoach,
        isStaff,
        clearAuthError,
        signInWithGoogle,
        switchAccount,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
