// S05 Report details (UC-07, UC-11, FR-07). Public information only – the verification answer is
// never part of the response (NFR-06). Claim button for eligible students (DR-04, PA4 DT1),
// Edit / Delete for the owner (FR-10).
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import SuggestedMatches from '../components/SuggestedMatches';
import { Alert, ErrorState, LoadingBlock, PhotoPlaceholder, StatusBadge, TypeBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/apiClient';
import { formatDate, formatDateTime } from '../lib/dates';
import { isClaimableBy, isEditable, isOwner } from '../lib/reports';
import { useAsync, useFlash } from '../lib/useAsync';
import { MESSAGES } from '../lib/validation';
import { claimsApi, reportsApi } from '../services/api';

/** Claim area of S05: the Claim button, or why the user cannot claim. */
export function ClaimSection({ report, user, myClaims }) {
  if (!user || user.role !== 'Student' || report.type !== 'Found' || isOwner(report, user)) return null;

  const pending = myClaims?.find((c) => c.status === 'Pending');
  if (myClaims?.length > 0) {
    return (
      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
        <p className="font-medium text-slate-800">Your claims for this item</p>
        <ul className="space-y-1">
          {myClaims.map((c) => (
            <li key={c.claim_id} className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Submitted {formatDateTime(c.created_at)}</span>
              <StatusBadge status={c.status} />
            </li>
          ))}
        </ul>
        {pending && <p className="text-slate-600">An administrator will review your claim.</p>}
        {!pending && isClaimableBy(report, user) && (
          <Link to={`/reports/${report.report_id}/claim`} className="btn-primary mt-1">
            Claim again
          </Link>
        )}
      </div>
    );
  }

  if (!isClaimableBy(report, user)) {
    return <Alert type="warning">{MESSAGES.notAcceptingClaims}.</Alert>;
  }
  return (
    <Link to={`/reports/${report.report_id}/claim`} className="btn-primary w-full sm:w-auto">
      This is mine – Claim
    </Link>
  );
}

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

export default function ReportDetailsPage() {
  const { reportId } = useParams();
  const { currentUser, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [flash, clearFlash] = useFlash(location);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState('');

  const { data: report, loading, error, errorObj, reload } = useAsync(() => reportsApi.get(reportId), [reportId]);

  const mayHaveClaims = Boolean(report && currentUser?.role === 'Student' && report.type === 'Found' && !isOwner(report, currentUser));
  const myClaims = useAsync(
    () => (mayHaveClaims ? claimsApi.list({ report_id: reportId }).then((r) => r.items) : []),
    [mayHaveClaims, reportId],
  );

  const backTo = isAdmin ? '/admin/reports' : '/';
  const matchesFromCreate = location.state?.suggestedMatches;

  async function handleDelete() {
    if (!window.confirm('Delete this report? This cannot be undone.')) return;
    setDeleting(true);
    setActionError('');
    try {
      await reportsApi.remove(reportId);
      navigate('/', { replace: true, state: { flash: 'Your report has been deleted.' } });
    } catch (err) {
      setActionError(errorMessage(err));
      setDeleting(false);
    }
  }

  if (loading) return <LoadingBlock />;
  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to={backTo} className="text-sm font-medium text-indigo-700 hover:underline">
          ‹ Back
        </Link>
        <ErrorState message={errorObj?.status === 404 ? 'This report does not exist or has been deleted.' : error} onRetry={errorObj?.status === 404 ? undefined : reload} />
      </div>
    );
  }

  const owner = isOwner(report, currentUser);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link to={backTo} className="inline-block text-sm font-medium text-indigo-700 hover:underline">
        ‹ Back
      </Link>
      <Alert type="success" onClose={clearFlash}>
        {flash}
      </Alert>

      {owner && matchesFromCreate && (
        <SuggestedMatches
          items={matchesFromCreate}
          title="Possible matches for your report"
          description="The matching engine found these reports right after you posted."
        />
      )}

      <article className="card overflow-hidden md:grid md:grid-cols-2">
        <div className="aspect-[4/3] bg-slate-100 md:aspect-auto md:min-h-80">
          {report.photo_url ? (
            <img src={report.photo_url} alt={report.title} className="h-full w-full object-cover" />
          ) : (
            <PhotoPlaceholder className="h-full min-h-60 w-full" />
          )}
        </div>

        <div className="flex flex-col gap-5 p-5 sm:p-7">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <TypeBadge type={report.type} />
              <StatusBadge status={report.status} />
              {owner && <span className="text-xs font-medium text-slate-500">Posted by you</span>}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{report.title}</h1>
          </div>

          <dl className="grid grid-cols-2 gap-4">
            <Detail label="Category">{report.category}</Detail>
            <Detail label="Colour">{report.color}</Detail>
            <Detail label="Location">{report.location}</Detail>
            <Detail label={report.type === 'Found' ? 'Date found' : 'Date lost'}>{formatDate(report.date)}</Detail>
            <Detail label="Posted">{formatDateTime(report.created_at)}</Detail>
            {report.updated_at && report.updated_at !== report.created_at && (
              <Detail label="Last updated">{formatDateTime(report.updated_at)}</Detail>
            )}
          </dl>

          <div>
            <h2 className="text-xs font-medium uppercase tracking-wide text-slate-500">Description</h2>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800">{report.description}</p>
          </div>

          <Alert type="error">{actionError}</Alert>

          <div className="mt-auto space-y-3 border-t border-slate-100 pt-5">
            {!myClaims.loading && <ClaimSection report={report} user={currentUser} myClaims={myClaims.data} />}

            {owner && (
              <div className="flex flex-wrap gap-2">
                {isEditable(report) ? (
                  <Link to={`/reports/${report.report_id}/edit`} className="btn-secondary">
                    Edit
                  </Link>
                ) : (
                  <span className="text-xs text-slate-500">This report can no longer be edited (status “{report.status}”).</span>
                )}
                <button type="button" className="btn-danger" onClick={handleDelete} disabled={deleting}>
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
