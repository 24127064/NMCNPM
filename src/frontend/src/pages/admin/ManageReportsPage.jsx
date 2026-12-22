// S09 Admin: manage reports (UC-13, FR-13). All reports with a status dropdown and a delete action,
// and a banner with the number of unreviewed claims.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import Pagination from '../../components/Pagination';
import { Alert, EmptyState, ErrorState, LoadingBlock, PageHeader, TypeBadge } from '../../components/ui';
import { errorMessage } from '../../lib/apiClient';
import { REPORT_STATUSES, REPORT_TYPES } from '../../lib/constants';
import { formatDate } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';
import { adminApi, claimsApi } from '../../services/api';

const PAGE_SIZE = 20;

export default function ManageReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') || '';
  const type = searchParams.get('type') || '';
  const q = searchParams.get('q') || '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [keyword, setKeyword] = useState(q);
  const [message, setMessage] = useState({ type: 'success', text: '' });
  const [busyId, setBusyId] = useState(null);

  const pending = useAsync(() => claimsApi.list({ status: 'Pending' }).then((r) => r.items.length), []);
  const list = useAsync(
    () => adminApi.listReports({ page, size: PAGE_SIZE, status, type, q: q || undefined }),
    [page, status, type, q],
  );

  function updateParams(next) {
    const merged = { status, type, q, page: 1, ...next };
    const params = {};
    Object.entries(merged).forEach(([k, v]) => {
      if (v && !(k === 'page' && v === 1)) params[k] = String(v);
    });
    setSearchParams(params);
  }

  async function changeStatus(report, nextStatus) {
    if (nextStatus === report.status) return;
    setBusyId(report.report_id);
    setMessage({ type: 'success', text: '' });
    try {
      const updated = await adminApi.setReportStatus(report.report_id, nextStatus);
      list.setData((d) => ({ ...d, items: d.items.map((r) => (r.report_id === updated.report_id ? updated : r)) }));
      setMessage({ type: 'success', text: `“${report.title}” is now ${nextStatus}.` });
    } catch (err) {
      setMessage({ type: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(report) {
    if (!window.confirm(`Delete “${report.title}”? Use this for spam, duplicate or inappropriate reports.`)) return;
    setBusyId(report.report_id);
    setMessage({ type: 'success', text: '' });
    try {
      await adminApi.deleteReport(report.report_id);
      setMessage({ type: 'success', text: `“${report.title}” has been deleted.` });
      list.reload();
    } catch (err) {
      setMessage({ type: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  const items = list.data?.items || [];
  const pendingCount = pending.data || 0;

  return (
    <div className="space-y-5">
      <PageHeader title="Manage reports" description="Update report statuses and remove spam or duplicate posts." />

      {pendingCount > 0 && (
        <Alert type="info">
          <span className="font-semibold">
            There {pendingCount === 1 ? 'is 1 unreviewed claim' : `are ${pendingCount} unreviewed claims`}.
          </span>{' '}
          <Link to="/admin/claims" className="font-semibold underline">
            Review claims ›
          </Link>
        </Alert>
      )}
      <Alert type={message.type} onClose={() => setMessage({ type: 'success', text: '' })}>
        {message.text}
      </Alert>

      <div className="card flex flex-col gap-3 p-4 md:flex-row md:items-end">
        <form
          role="search"
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ q: keyword.trim() });
          }}
        >
          <label className="flex-1 text-sm">
            <span className="mb-1 block font-medium text-slate-700">Search</span>
            <input type="search" className="input" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Item name or keyword" />
          </label>
          <button type="submit" className="btn-secondary self-end">
            Search
          </button>
        </form>
        <label className="text-sm md:w-48">
          <span className="mb-1 block font-medium text-slate-700">Status</span>
          <select className="input" value={status} onChange={(e) => updateParams({ status: e.target.value })}>
            <option value="">All statuses</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm md:w-40">
          <span className="mb-1 block font-medium text-slate-700">Type</span>
          <select className="input" value={type} onChange={(e) => updateParams({ type: e.target.value })}>
            <option value="">All types</option>
            {REPORT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>

      {list.loading ? (
        <LoadingBlock />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : items.length === 0 ? (
        <EmptyState title="No reports match these filters." />
      ) : (
        <>
          <p className="text-sm text-slate-600">{list.data.total_items} report(s)</p>
          <div className="card overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Item</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  <th scope="col" className="hidden px-4 py-3 md:table-cell">Category</th>
                  <th scope="col" className="hidden px-4 py-3 lg:table-cell">Location</th>
                  <th scope="col" className="hidden px-4 py-3 md:table-cell">Posted</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((report) => (
                  <tr key={report.report_id} className="hover:bg-slate-50">
                    <td className="max-w-64 px-4 py-3">
                      <Link to={`/reports/${report.report_id}`} className="block truncate font-medium text-slate-900 hover:text-indigo-700">
                        {report.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <TypeBadge type={report.type} />
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">{report.category}</td>
                    <td className="hidden px-4 py-3 text-slate-600 lg:table-cell">{report.location}</td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">{formatDate(report.created_at)}</td>
                    <td className="px-4 py-3">
                      <label className="sr-only" htmlFor={`status-${report.report_id}`}>
                        Status of {report.title}
                      </label>
                      <select
                        id={`status-${report.report_id}`}
                        className="input py-1.5!"
                        value={report.status}
                        disabled={busyId === report.report_id}
                        onChange={(e) => changeStatus(report, e.target.value)}
                      >
                        {REPORT_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="btn-danger px-3! py-1.5!"
                        onClick={() => handleDelete(report)}
                        disabled={busyId === report.report_id}
                        aria-label={`Delete ${report.title}`}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={list.data.page} totalPages={list.data.total_pages} onPageChange={(p) => updateParams({ page: p })} />
        </>
      )}
    </div>
  );
}
