import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { AuthContext, AuthStatus } from '../context/AuthContext';

export const STUDENT_A = { uid: 'uid-a', email: 'studenta@example.com', username: 'Student A', role: 'Student' };
export const STUDENT_B = { uid: 'uid-b', email: 'studentb@example.com', username: 'Student B', role: 'Student' };
export const ADMIN = { uid: 'uid-admin', email: 'admin@example.com', username: 'Admin', role: 'Admin' };

export function fakeAuth(overrides = {}) {
  const user = 'user' in overrides ? overrides.user : STUDENT_A;
  return {
    currentUser: user,
    authStatus: user ? AuthStatus.AUTHENTICATED : AuthStatus.UNAUTHENTICATED,
    authError: '',
    isConfigured: true,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'Admin',
    isStudent: user?.role === 'Student',
    getIdToken: async () => 'token',
    register: async () => user,
    login: async () => user,
    logout: async () => {},
    ...overrides,
  };
}

/** Shows the current path so tests can assert redirects. */
export function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

/**
 * Renders `ui` inside a fake AuthContext and a MemoryRouter.
 * `routes` lets a test mount several paths (for redirect checks).
 */
export function renderWithProviders(ui, { auth = fakeAuth(), route = '/', path = '*', routes } = {}) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          {routes || <Route path={path} element={ui} />}
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

/** A File of an exact byte size without allocating the bytes. */
export function makeFile(name, type, size) {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}
