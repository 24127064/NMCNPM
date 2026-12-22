// One function per REST endpoint of docs/design/refind_rest_api_contract.md.
// Pages call these instead of building URLs themselves.
import { apiClient } from '../lib/apiClient';

const enc = encodeURIComponent;

export const authApi = {
  /** POST /auth/profile – create the Firestore user record right after Firebase sign-up (FR-01). */
  createProfile: (username) => apiClient.post('/auth/profile', { username }),
  /** GET /auth/me – profile + role of the signed-in user (FR-02, NFR-05). */
  me: () => apiClient.get('/auth/me'),
};

export const reportsApi = {
  /** POST /reports – returns { report, suggested_matches } (FR-04, FR-05, FR-08). */
  create: (data) => apiClient.post('/reports', data),
  /** GET /reports – Available reports, paginated + search + filters (FR-06, FR-09, FR-15). */
  list: ({ page = 1, size = 20, q, type, category, location, color } = {}) =>
    apiClient.get('/reports', { page, size, q, type, category, location, color }),
  /** GET /reports/suggestions – up to 5 matches for the current student (FR-08). */
  suggestions: () => apiClient.get('/reports/suggestions'),
  /** GET /reports/me – the student's own reports (FR-10). */
  mine: () => apiClient.get('/reports/me'),
  /** GET /reports/{id} – public details, never contains verification_answer (FR-07, NFR-06). */
  get: (reportId) => apiClient.get(`/reports/${enc(reportId)}`),
  /** PUT /reports/{id} – owner only, report must be Available (FR-10). */
  update: (reportId, data) => apiClient.put(`/reports/${enc(reportId)}`, data),
  /** DELETE /reports/{id} – owner only (FR-10). */
  remove: (reportId) => apiClient.delete(`/reports/${enc(reportId)}`),
};

export const claimsApi = {
  /** POST /reports/{id}/claims – claim an Available Found report (FR-11, DR-03). */
  submit: (reportId, data) => apiClient.post(`/reports/${enc(reportId)}/claims`, data),
  /** GET /claims – admins see all claims, students only their own (FR-12, NFR-06). */
  list: ({ status, report_id } = {}) => apiClient.get('/claims', { status, report_id }),
  /** PATCH /claims/{id}/review – admin approves or rejects (FR-12, DR-04). */
  review: (claimId, decision) => apiClient.patch(`/claims/${enc(claimId)}/review`, { decision }),
};

export const adminApi = {
  /** GET /admin/reports – every report whatever its status (FR-13, screen S09). */
  listReports: ({ page = 1, size = 20, q, status, type, category, location, color } = {}) =>
    apiClient.get('/admin/reports', { page, size, q, status, type, category, location, color }),
  /** PATCH /admin/reports/{id}/status (FR-13). */
  setReportStatus: (reportId, status) => apiClient.patch(`/admin/reports/${enc(reportId)}/status`, { status }),
  /** DELETE /admin/reports/{id} (FR-13). */
  deleteReport: (reportId) => apiClient.delete(`/admin/reports/${enc(reportId)}`),
  /** POST /admin/claims/{id}/return – record the hand-over, report becomes Closed (FR-14). */
  recordReturn: (claimId, data) => apiClient.post(`/admin/claims/${enc(claimId)}/return`, data),
};
