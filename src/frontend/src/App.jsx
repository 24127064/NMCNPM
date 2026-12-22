// Routes for the 11 screens of PA3 §6.1. ProtectedRoute = ClientRouteGuard (role-based).
import { Route, Routes } from 'react-router';
import { AppLayout } from './components/Layout';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { ROLES } from './lib/constants';
import ManageReportsPage from './pages/admin/ManageReportsPage';
import ReturnRecordPage from './pages/admin/ReturnRecordPage';
import ReviewClaimsPage from './pages/admin/ReviewClaimsPage';
import ClaimFormPage from './pages/ClaimFormPage';
import CreateReportPage from './pages/CreateReportPage';
import EditReportPage from './pages/EditReportPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import MyReportsPage from './pages/MyReportsPage';
import NotFoundPage from './pages/NotFoundPage';
import RegisterPage from './pages/RegisterPage';
import ReportDetailsPage from './pages/ReportDetailsPage';

const STUDENT = [ROLES.STUDENT];
const ADMIN = [ROLES.ADMIN];
const ANY = [ROLES.STUDENT, ROLES.ADMIN];

export default function App() {
  return (
    <Routes>
      {/* S01, S02 */}
      <Route element={<PublicOnlyRoute />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<AppLayout />}>
        {/* Student screens: S03, S04, S06, S07, S08 */}
        <Route element={<ProtectedRoute roles={STUDENT} />}>
          <Route index element={<HomePage />} />
          <Route path="/reports/new" element={<CreateReportPage />} />
          <Route path="/reports/:reportId/claim" element={<ClaimFormPage />} />
          <Route path="/reports/:reportId/edit" element={<EditReportPage />} />
          <Route path="/my-reports" element={<MyReportsPage />} />
        </Route>

        {/* S05 – students and administrators */}
        <Route element={<ProtectedRoute roles={ANY} />}>
          <Route path="/reports/:reportId" element={<ReportDetailsPage />} />
        </Route>

        {/* Admin screens: S09, S10, S11 */}
        <Route element={<ProtectedRoute roles={ADMIN} />}>
          <Route path="/admin/reports" element={<ManageReportsPage />} />
          <Route path="/admin/claims" element={<ReviewClaimsPage />} />
          <Route path="/admin/returns" element={<ReturnRecordPage />} />
        </Route>

        <Route element={<ProtectedRoute roles={ANY} />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
