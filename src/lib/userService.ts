import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from './firestoreError';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const PRIMARY_ADMIN_EMAIL = 'dikshithbr1354@gmail.com';
export const UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHOTO_URL_PATTERN = /^https?:\/\/.*$/;
export const MAX_DISPLAY_NAME_LENGTH = 120;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_PHOTO_URL_LENGTH = 1024;

export type UserRole = 'primary_admin' | 'admin' | 'coach' | 'member';
export type AssignableRole = 'admin' | 'coach' | 'member';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  createdAt: Timestamp | null;
  lastLoginAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function sanitizeDisplayName(displayName: string | null | undefined, email: string): string {
  const cleaned = (displayName ?? '').trim();
  const fallback = email.split('@')[0]?.trim() || 'LSA Member';
  const candidate = cleaned.length > 0 ? cleaned : fallback;
  return candidate.slice(0, MAX_DISPLAY_NAME_LENGTH);
}

export function sanitizePhotoUrl(photoURL: string | null | undefined): string {
  const cleaned = (photoURL ?? '').trim();
  if (!cleaned || !PHOTO_URL_PATTERN.test(cleaned)) {
    return '';
  }
  return cleaned.slice(0, MAX_PHOTO_URL_LENGTH);
}

function validateUserIdentity(user: User): {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
} {
  if (!UID_PATTERN.test(user.uid)) {
    throw new Error('Invalid user identifier received from authentication provider.');
  }

  const email = (user.email ?? '').trim();
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new Error('A verified Google account email is required to sign in to LSA.');
  }

  return {
    uid: user.uid,
    email,
    displayName: sanitizeDisplayName(user.displayName, email),
    photoURL: sanitizePhotoUrl(user.photoURL),
  };
}

export async function syncUserProfileOnSignIn(user: User): Promise<void> {
  const identity = validateUserIdentity(user);
  const userPath = `users/${identity.uid}`;
  const adminPath = `admins/${identity.uid}`;
  const userRef = doc(db, 'users', identity.uid);
  const adminRef = doc(db, 'admins', identity.uid);
  const isPrimary = isPrimaryAdminEmail(identity.email);

  let existingUserSnap;
  try {
    existingUserSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let existingAdminSnap = null;
  if (isPrimary) {
    try {
      existingAdminSnap = await getDoc(adminRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, adminPath);
    }
  }

  if (!existingUserSnap.exists()) {
    if (isPrimary) {
      const batch = writeBatch(db);
      batch.set(userRef, {
        uid: identity.uid,
        email: identity.email,
        displayName: identity.displayName,
        photoURL: identity.photoURL,
        role: 'primary_admin',
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (!existingAdminSnap?.exists()) {
        batch.set(adminRef, {
          uid: identity.uid,
          email: identity.email,
          displayName: identity.displayName,
          role: 'primary_admin',
          grantedBy: identity.uid,
          grantedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
      return;
    }

    try {
      await setDoc(userRef, {
        uid: identity.uid,
        email: identity.email,
        displayName: identity.displayName,
        photoURL: identity.photoURL,
        role: 'member',
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return;
  }

  const currentRole = existingUserSnap.data().role as UserRole | undefined;

  if (isPrimary && (!existingAdminSnap?.exists() || currentRole !== 'primary_admin')) {
    const batch = writeBatch(db);
    if (!existingAdminSnap?.exists()) {
      batch.set(adminRef, {
        uid: identity.uid,
        email: identity.email,
        displayName: identity.displayName,
        role: 'primary_admin',
        grantedBy: identity.uid,
        grantedAt: serverTimestamp(),
      });
    }
    batch.update(userRef, {
      displayName: identity.displayName,
      photoURL: identity.photoURL,
      email: identity.email,
      role: 'primary_admin',
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    return;
  }

  try {
    await updateDoc(userRef, {
      displayName: identity.displayName,
      photoURL: identity.photoURL,
      email: identity.email,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function assignUserRole(
  primaryAdminUid: string,
  targetUser: UserProfile,
  newRole: AssignableRole,
): Promise<void> {
  if (!UID_PATTERN.test(primaryAdminUid) || !UID_PATTERN.test(targetUser.uid)) {
    throw new Error('Invalid user identifier.');
  }
  if (
    targetUser.uid === primaryAdminUid ||
    targetUser.role === 'primary_admin' ||
    isPrimaryAdminEmail(targetUser.email)
  ) {
    throw new Error('Primary admin permissions cannot be modified.');
  }
  if (targetUser.role === newRole) {
    return;
  }

  const userRef = doc(db, 'users', targetUser.uid);
  const adminRef = doc(db, 'admins', targetUser.uid);
  const coachRef = doc(db, 'coaches', targetUser.uid);

  let adminSnap;
  let coachSnap;
  try {
    [adminSnap, coachSnap] = await Promise.all([getDoc(adminRef), getDoc(coachRef)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${targetUser.uid}`);
  }

  const cleanName = sanitizeDisplayName(targetUser.displayName, targetUser.email);
  const batch = writeBatch(db);

  if (newRole === 'admin') {
    if (coachSnap.exists()) {
      batch.delete(coachRef);
    }
    batch.set(adminRef, {
      uid: targetUser.uid,
      email: targetUser.email,
      displayName: cleanName,
      role: 'admin',
      grantedBy: primaryAdminUid,
      grantedAt: serverTimestamp(),
    });
  } else if (newRole === 'coach') {
    if (adminSnap.exists()) {
      batch.delete(adminRef);
    }
    batch.set(coachRef, {
      uid: targetUser.uid,
      email: targetUser.email,
      displayName: cleanName,
      role: 'coach',
      grantedBy: primaryAdminUid,
      grantedAt: serverTimestamp(),
    });
  } else {
    if (adminSnap.exists()) {
      batch.delete(adminRef);
    }
    if (coachSnap.exists()) {
      batch.delete(coachRef);
    }
  }

  batch.update(userRef, {
    role: newRole,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'primary_admin':
      return 'Primary Admin';
    case 'admin':
      return 'Admin';
    case 'coach':
      return 'Coach';
    default:
      return 'Member';
  }
}

export function formatTimestamp(value: Timestamp | null | undefined): string {
  if (!value) {
    return 'Just now';
  }
  const date = value.toDate();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(value: Timestamp | null | undefined): string {
  if (!value) {
    return 'Today';
  }
  const date = value.toDate();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}
