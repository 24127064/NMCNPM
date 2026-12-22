// S07 My reports (UC-10, FR-10): the student's own lost and found reports with edit and delete
// actions, plus a second tab with the status of the claims the student has submitted.
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Alert, EmptyState, ErrorState, LoadingBlock, PageHeader, PhotoPlaceholder, StatusBadge, TypeBadge } from '../components/ui';
import { errorMessage } from '../lib/apiClient';
import { formatDate, formatDateTime } from '../lib/dates';
import { isEditable } from '../lib/reports';
import { useAsync, useFlash } from '../lib/useAsync';
import { claimsApi, reportsApi } from '../services/api';

function ReportsTab() {
  const { data, loading, error, reload, setData } = useAsync(() => reportsApi.mine().then((r) => r.items), []);
  const [deletingId, setDeletingId] = useState(null);
  const [message, setMessage] = useState({ type: 'success', text: '' });

  async function handleDelete(report) {
    if (!window.confirm(`Delete “${report.title}”? This cannot be undone.`)) return;
    setDeletingId(report.report_id);
    setMessage({ type: 'success', text: '' });
    try {
      await reportsApi.remove(report.report_id);
      setData((items) => items.filter((r) => r.report_id !== report.report_id));
      setMessage({ type: 'success', text: `“${report.title}” has been deleted.` });
    } catch (err) {
      setMessage({ type: 'error', text: errorMessage(err) });
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) {
    return (
      <EmptyState title="You have not posted any reports yet.">
        <Link to="/reports/new" className="btn-primary mt-3">
          Create Post
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-3">
      <Alert type={message.type} onClose={() => setMessage({ type: 'success', text: '' })}>
        {message.text}
      </Alert>
      <ul className="space-y-3">
        {data.map((report) => (
          <li key={report.report_id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <div className="h-20 w-full shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:w-28">
              {report.photo_url ? (
                <img src={report.photo_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <PhotoPlaceholder className="h-full w-full" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <TypeBadge type={report.type} />
                <StatusBadge status={report.status} />
              </div>
              <Link to={`/reports/${report.report_id}`} className="block truncate font-semibold text-slate-900 hover:text-indigo-700">
                {report.title}
              </Link>
              <p className="text-sm text-slate-600">
                {report.category} · {report.location} · {formatDate(report.date)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link to={`/reports/${report.report_id}`} className="btn-secondary">
                View
              </Link>
              {isEditable(report) && (
                <Link to={`/reports/${report.report_id}/edit`} className="btn-secondary">
                  Edit
                </Link>
              )}
              <button
                type="button"
                className="btn-danger"
                onClick={() => handleDelete(report)}
                disabled={deletingId === report.report_id}
                aria-label={`Delete ${report.title}`}
              >
                {deletingId === report.report_id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ClaimsTab() {
  const { data, loading, error, reload } = useAsync(() => claimsApi.list().then((r) => r.items), []);

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) return <EmptyState title="You have not claimed any item yet." />;

  return (
    <ul className="space-y-3">
      {data.map((claim) => (
        <li key={claim.claim_id} className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link to={`/reports/${claim.report_id}`} className="font-semibold text-slate-900 hover:text-indigo-700">
              {claim.report_title || 'Deleted report'}
            </Link>
            <p className="text-sm text-slate-600">Submitted {formatDateTime(claim.created_at)}</p>
            {claim.status === 'Approved' && (
              <p className="mt-1 text-sm text-emerald-700">Approved – bring your student ID card to the lost-and-found office to pick it up.</p>
            )}
          </div>
          <StatusBadge status={claim.status} />
        </li>
      ))}
    </ul>
  );
}

export default function MyReportsPage() {
  const location = useLocation();
  const [flash, clearFlash] = useFlash(location);
  const [tab, setTab] = useState('reports');

  const tabClass = (name) =>
    `-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${
      tab === name ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-700'
    }`;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="My reports"
        description="Everything you have posted and claimed."
        actions={
          <Link to="/reports/new" className="btn-primary">
            + Create Post
          </Link>
        }
      />
      <Alert type="success" onClose={clearFlash} className="mb-4">
        {flash}
      </Alert>
      <div role="tablist" aria-label="My activity" className="mb-5 flex border-b border-slate-200">
        <button type="button" role="tab" aria-selected={tab === 'reports'} className={tabClass('reports')} onClick={() => setTab('reports')}>
          My reports
        </button>
        <button type="button" role="tab" aria-selected={tab === 'claims'} className={tabClass('claims')} onClick={() => setTab('claims')}>
          My claims
        </button>
      </div>
      <div role="tabpanel">{tab === 'reports' ? <ReportsTab /> : <ClaimsTab />}</div>
    </div>
  );
}
