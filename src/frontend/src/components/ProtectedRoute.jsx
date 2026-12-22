// ClientRouteGuard (PA3 §4.2.1): blocks pages the current user may not open. The backend checks
// roles again on every request (NFR-05); this guard only keeps the UI consistent (PA4 TC-51).
import { Navigate, Outlet, useLocation } from 'react-router';
import { AuthStatus, useAuth } from '../context/AuthContext';
import { ROLES } from '../lib/constants';
import { FullPageSpinner } from './ui';

/** Where each role lands after login (PA3 S02: administrators go to S09). */
export const homePathFor = (role) => (role === ROLES.ADMIN ? '/admin/reports' : '/');

/** canActivate(requiredRole): true when the user is signed in and has one of the roles. */
export function canActivate(user, roles) {
  if (!user) return false;
  return !roles || roles.length === 0 || roles.includes(user.role);
}

/** Pages for signed-in users. `roles` limits the page to Student and/or Admin. */
export function ProtectedRoute({ roles, children }) {
  const { authStatus, currentUser } = useAuth();
  const location = useLocation();

  if (authStatus === AuthStatus.LOADING) return <FullPageSpinner />;
  if (authStatus !== AuthStatus.AUTHENTICATED || !currentUser) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (!canActivate(currentUser, roles)) return <Navigate to={homePathFor(currentUser.role)} replace />;
  return children ?? <Outlet />;
}

/** Login / Register: a signed-in user is sent to the page they wanted, or to their home page. */
export function PublicOnlyRoute({ children }) {
  const { authStatus, currentUser } = useAuth();
  const location = useLocation();

  if (authStatus === AuthStatus.LOADING) return <FullPageSpinner />;
  if (authStatus === AuthStatus.AUTHENTICATED && currentUser) {
    const from = location.state?.from;
    const target = from?.pathname ? `${from.pathname}${from.search || ''}` : homePathFor(currentUser.role);
    return <Navigate to={target} replace />;
  }
  return children ?? <Outlet />;
}
