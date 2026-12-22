// AuthContext – register creates the Firestore profile (FR-01), login loads the role (FR-02),
// logout clears the session (FR-03).
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listeners = [];
const fakeAuth = { currentUser: null };

vi.mock('../lib/firebase', () => ({
  auth: fakeAuth,
  isFirebaseConfigured: true,
  getCurrentIdToken: async () => 'token',
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth, cb) => {
    listeners.push(cb);
    cb(fakeAuth.currentUser);
    return () => {};
  },
  createUserWithEmailAndPassword: vi.fn(async (_a, email) => {
    fakeAuth.currentUser = { uid: 'new-uid', email };
    return { user: fakeAuth.currentUser };
  }),
  signInWithEmailAndPassword: vi.fn(async (_a, email) => {
    fakeAuth.currentUser = { uid: 'admin-uid', email };
    return { user: fakeAuth.currentUser };
  }),
  signOut: vi.fn(async () => {
    fakeAuth.currentUser = null;
    listeners.forEach((cb) => cb(null));
  }),
}));

vi.mock('../services/api', () => ({
  authApi: { me: vi.fn(), createProfile: vi.fn() },
}));

const { authApi } = await import('../services/api');
const { AuthProvider, useAuth } = await import('./AuthContext');

let api;
function Probe() {
  api = useAuth();
  return (
    <p data-testid="state">
      {api.authStatus}|{api.currentUser?.role || '-'}|{api.currentUser?.username || '-'}
    </p>
  );
}

const notFound = () => Object.assign(new Error('User profile not found'), { status: 404 });

beforeEach(() => {
  listeners.length = 0;
  fakeAuth.currentUser = null;
  authApi.me.mockReset();
  authApi.createProfile.mockReset();
});

describe('AuthContext', () => {
  it('starts unauthenticated when nobody is signed in', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('unauthenticated|-|-'));
  });

  it('TC-01: register creates the Firebase account, then the Student profile with the chosen name', async () => {
    authApi.me.mockRejectedValue(notFound());
    authApi.createProfile.mockResolvedValue({ uid: 'new-uid', email: 'newuser01@example.com', username: 'Nguyen Van A', role: 'Student' });
    render(<AuthProvider><Probe /></AuthProvider>);

    await act(() => api.register('newuser01@example.com', 'Abc123', 'Nguyen Van A'));

    expect(authApi.createProfile).toHaveBeenCalledTimes(1);
    expect(authApi.createProfile).toHaveBeenCalledWith('Nguyen Van A');
    expect(screen.getByTestId('state')).toHaveTextContent('authenticated|Student|Nguyen Van A');
  });

  it('TC-09: login loads the role from GET /auth/me', async () => {
    authApi.me.mockResolvedValue({ uid: 'admin-uid', email: 'admin@example.com', username: 'Admin', role: 'Admin' });
    render(<AuthProvider><Probe /></AuthProvider>);

    const profile = await act(() => api.login('admin@example.com', 'Admin123'));
    expect(profile.role).toBe('Admin');
    expect(api.isAdmin).toBe(true);
    expect(authApi.createProfile).not.toHaveBeenCalled();
  });

  it('signs out again when the profile cannot be loaded', async () => {
    authApi.me.mockRejectedValue(Object.assign(new Error('Cannot reach the server.'), { status: 0 }));
    render(<AuthProvider><Probe /></AuthProvider>);

    await expect(act(() => api.login('admin@example.com', 'Admin123'))).rejects.toThrow('Cannot reach the server.');
    expect(fakeAuth.currentUser).toBeNull();
    expect(screen.getByTestId('state')).toHaveTextContent('unauthenticated');
  });

  it('TC-10: logout clears the session', async () => {
    authApi.me.mockResolvedValue({ uid: 'admin-uid', email: 'a@b.c', username: 'A', role: 'Student' });
    render(<AuthProvider><Probe /></AuthProvider>);
    await act(() => api.login('a@b.c', 'Abc123'));
    await act(() => api.logout());
    expect(screen.getByTestId('state')).toHaveTextContent('unauthenticated|-|-');
  });
});
