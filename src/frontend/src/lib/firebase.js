// Firebase Authentication SDK wrapper. Only email/password sign-in is used (FR-01, FR-02).
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { firebaseConfig } from './config';

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId,
);

export const auth = isFirebaseConfigured ? getAuth(initializeApp(firebaseConfig)) : null;

if (!isFirebaseConfigured && import.meta.env.MODE !== 'test') {
  console.warn('[ReFind] Firebase is not configured. Fill the VITE_FIREBASE_* variables (see .env.example).');
}

/** Returns a fresh Firebase ID token for the signed-in user, or null when signed out. */
export async function getCurrentIdToken() {
  const user = auth?.currentUser;
  return user ? user.getIdToken() : null;
}
