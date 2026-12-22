// ClientRouteGuard – PA4 TC-09, TC-10, TC-51 (the React router blocks admin screens for students).
import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthStatus } from '../context/AuthContext';
import { ADMIN, fakeAuth, renderWithProviders, STUDENT_A } from '../test/utils';
import { canActivate, homePathFor, ProtectedRoute, PublicOnlyRoute } from './ProtectedRoute';

const routes = (
  <>
    <Route element={<PublicOnlyRoute />}>
      <Route path="/login" element={<p>Login page</p>} />
    </Route>
    <Route element={<ProtectedRoute roles={['Student']} />}>
      <Route path="/" element={<p>Student home</p>} />
    </Route>
    <Route element={<ProtectedRoute roles={['Admin']} />}>
      <Route path="/admin/reports" element={<p>Admin reports</p>} />
    </Route>
  </>
);

describe('ProtectedRoute', () => {
  it('redirects anonymous users to the Login page (TC-10)', () => {
    renderWithProviders(null, { auth: fakeAuth({ user: null }), route: '/', routes });
    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('shows a spinner while the session is being restored', () => {
    renderWithProviders(null, { auth: fakeAuth({ authStatus: AuthStatus.LOADING }), route: '/', routes });
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });

  it('blocks admin screens for a student (TC-51)', () => {
    renderWithProviders(null, { auth: fakeAuth({ user: STUDENT_A }), route: '/admin/reports', routes });
    expect(screen.queryByText('Admin reports')).not.toBeInTheDocument();
    expect(screen.getByText('Student home')).toBeInTheDocument();
  });

  it('lets an administrator open the admin screens', () => {
    renderWithProviders(null, { auth: fakeAuth({ user: ADMIN }), route: '/admin/reports', routes });
    expect(screen.getByText('Admin reports')).toBeInTheDocument();
  });

  it('sends a signed-in administrator from Login to S09 (TC-09)', () => {
    renderWithProviders(null, { auth: fakeAuth({ user: ADMIN }), route: '/login', routes });
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/reports');
  });

  it('sends a signed-in student from Login to Home (TC-05)', () => {
    renderWithProviders(null, { auth: fakeAuth({ user: STUDENT_A }), route: '/login', routes });
    expect(screen.getByText('Student home')).toBeInTheDocument();
  });
});

describe('canActivate / homePathFor', () => {
  it('checks the role', () => {
    expect(canActivate(null, ['Student'])).toBe(false);
    expect(canActivate(STUDENT_A, ['Admin'])).toBe(false);
    expect(canActivate(ADMIN, ['Admin'])).toBe(true);
    expect(canActivate(STUDENT_A)).toBe(true);
    expect(homePathFor('Admin')).toBe('/admin/reports');
    expect(homePathFor('Student')).toBe('/');
  });
});
