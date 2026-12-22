// Turns Firebase Authentication error codes into the messages required by PA3 (S01, S02) and
// PA4 (TC-02, TC-06, TC-07). `field` tells the form where to show the message.
import { MESSAGES } from './validation';

const INVALID_LOGIN_CODES = new Set([
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/user-not-found',
  'auth/wrong-password',
  'auth/invalid-email',
  'auth/missing-password',
]);

const COMMON = {
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/network-request-failed': 'Cannot reach the authentication service. Check your connection and try again.',
  'auth/user-disabled': 'This account has been disabled. Please contact the campus administrator.',
  'auth/operation-not-allowed': 'Email/password sign-in is not enabled for this Firebase project.',
};

/** @returns {{ field: 'email'|'password'|null, message: string }} */
export function registerErrorMessage(err) {
  const code = err?.code;
  if (code === 'auth/email-already-in-use') return { field: 'email', message: MESSAGES.emailInUse };
  if (code === 'auth/invalid-email') return { field: 'email', message: MESSAGES.emailInvalid };
  if (code === 'auth/weak-password') return { field: 'password', message: MESSAGES.passwordTooShort };
  return { field: null, message: COMMON[code] || err?.message || 'Registration failed. Please try again.' };
}

/** The login message never says whether the email or the password was wrong (AC02.2). */
export function loginErrorMessage(err) {
  const code = err?.code;
  if (INVALID_LOGIN_CODES.has(code)) return MESSAGES.loginInvalid;
  return COMMON[code] || err?.message || 'Login failed. Please try again.';
}
