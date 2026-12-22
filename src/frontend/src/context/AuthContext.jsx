// AuthContext (PA3 §4.3.5): holds the client session – the Firebase user, the ReFind profile with
// its role (from GET /auth/me) and the auth status – and exposes register / login / logout.
// The Firebase ID token itself is read by APIClient through getCurrentIdToken().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { auth, getCurrentIdToken, isFirebaseConfigured } from '../lib/firebase';
import { errorMessage } from '../lib/apiClient';
import { ROLES } from '../lib/constants';
import { authApi } from '../services/api';

export const AuthStatus = {
  LOADING: 'loading',
  AUTHENTICATED: 'authenticated',
  UNAUTHENTICATED: 'unauthenticated',
};

const NOT_CONFIGURED = 'Firebase is not configured. Fill the VITE_FIREBASE_* variables in .env.local (see .env.example).';

const AuthContext = createContext(null);

const defaultUsername = (email) => (email || '').split('@')[0] || 'Student';

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authStatus, setAuthStatus] = useState(isFirebaseConfigured ? AuthStatus.LOADING : AuthStatus.UNAUTHENTICATED);
  const [authError, setAuthError] = useState('');

  // Username typed on the Register page, used when the profile is created.
  const pendingUsername = useRef(null);
  // One profile request per Firebase user, shared by the auth listener and login/register.
  const profileRequest = useRef(null);

  /** GET /auth/me; when the profile does not exist yet, create it with POST /auth/profile (FR-01). */
  const loadProfile = useCallback((firebaseUser) => {
    if (profileRequest.current?.uid === firebaseUser.uid) return profileRequest.current.promise;

    const promise = (async () => {
      try {
        return await authApi.me();
      } catch (err) {
        if (err.status !== 404) throw err;
      }
      try {
        return await authApi.createProfile(pendingUsername.current || defaultUsername(firebaseUser.email));
      } catch (err) {
        if (err.status === 409) return authApi.me(); // created concurrently by the other caller
        throw err;
      }
    })();

    profileRequest.current = { uid: firebaseUser.uid, promise };
    promise.catch(() => {
      if (profileRequest.current?.promise === promise) profileRequest.current = null;
    });
    return promise;
  }, []);

  const applySignedOut = useCallback(() => {
    profileRequest.current = null;
    pendingUsername.current = null;
    setCurrentUser(null);
    setAuthStatus(AuthStatus.UNAUTHENTICATED);
    setAuthError('');
  }, []);

  // Restores the session on page load and follows sign-in / sign-out.
  useEffect(() => {
    if (!auth) return undefined;
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        applySignedOut();
        return;
      }
      try {
        const profile = await loadProfile(firebaseUser);
        if (auth.currentUser?.uid !== firebaseUser.uid) return; // signed out meanwhile
        setCurrentUser(profile);
        setAuthStatus(AuthStatus.AUTHENTICATED);
        setAuthError('');
      } catch (err) {
        setCurrentUser(null);
        setAuthStatus(AuthStatus.UNAUTHENTICATED);
        setAuthError(`We could not load your profile: ${errorMessage(err)}`);
      }
    });
  }, [loadProfile, applySignedOut]);

  /** Loads the profile right after sign-in; signs out again if that fails, to avoid a half session. */
  const finishSignIn = useCallback(
    async (firebaseUser) => {
      try {
        const profile = await loadProfile(firebaseUser);
        setCurrentUser(profile);
        setAuthStatus(AuthStatus.AUTHENTICATED);
        setAuthError('');
        return profile;
      } catch (err) {
        await signOut(auth).catch(() => {});
        applySignedOut();
        throw err;
      }
    },
    [loadProfile, applySignedOut],
  );

  const register = useCallback(
    async (email, password, username) => {
      if (!auth) throw new Error(NOT_CONFIGURED);
      pendingUsername.current = username?.trim() || null;
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      return finishSignIn(credential.user);
    },
    [finishSignIn],
  );

  const login = useCallback(
    async (email, password) => {
      if (!auth) throw new Error(NOT_CONFIGURED);
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      return finishSignIn(credential.user);
    },
    [finishSignIn],
  );

  /** FR-03: ends the session and clears the token. The caller navigates to the Login page. */
  const logout = useCallback(async () => {
    if (auth) await signOut(auth);
    applySignedOut();
  }, [applySignedOut]);

  const value = useMemo(
    () => ({
      currentUser,
      authStatus,
      authError,
      isConfigured: isFirebaseConfigured,
      isAuthenticated: authStatus === AuthStatus.AUTHENTICATED && Boolean(currentUser),
      isAdmin: currentUser?.role === ROLES.ADMIN,
      isStudent: currentUser?.role === ROLES.STUDENT,
      getIdToken: getCurrentIdToken,
      register,
      login,
      logout,
    }),
    [currentUser, authStatus, authError, register, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Lets tests render components with a fake session. */
export { AuthContext };
