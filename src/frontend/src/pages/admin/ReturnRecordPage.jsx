// S11 Admin: return record (UC-15, FR-14). Records the recipient, the return time and notes for an
// item whose claim was approved. The server creates the return record and closes the report in one
// transaction.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, EmptyState, ErrorState, Field, LoadingBlock, PageHeader, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/apiClient';
import { formatDateTime } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';
import { adminApi, claimsApi } from '../../services/api';

/** Approved claims whose report is still Awaiting Pickup = items waiting to be handed over. */
async function loadAwaitingHandover() {
  const [claims, reports] = await Promise.all([
    claimsApi.list({ status: 'Approved' }),
    adminApi.listReports({ status: 'Awaiting Pickup', size: 100 }),
  ]);
  const awaiting = new Map(reports.items.map((r) => [r.report_id, r]));
  return claims.items
    .filter((c) => awaiting.has(c.report_id))
    .map((c) => ({ ...c, report: awaiting.get(c.report_id) }));
}

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="col-span-2 break-words font-medium text-slate-900">{children || '—'}</dd>
    </div>
  );
}

export default function ReturnRecordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, loading, error, reload, setData } = useAsync(loadAwaitingHandover, []);
  const [notes, setNotes] = useState('');
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [recorded, setRecorded] = useState([]); // return records created in this session

  const items = useMemo(() => data || [], [data]);
  const selectedId = searchParams.get('claim');
  const selected = items.find((c) => c.claim_id === selectedId) || items[0];

  function select(claimId) {
    setSearchParams({ claim: claimId });
    setNotes('');
    setChecked(false);
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selected) return;
    if (!checked) {
      setFormError("Please confirm that you checked the recipient's student ID card.");
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const record = await adminApi.recordReturn(selected.claim_id, {
        student_id: selected.claimant_id, // RETURN_RECORD.student_id = recipient's user uid
        handover_notes: notes.trim() || null,
      });
      setRecorded((list) => [{ ...record, claim: selected }, ...list]);
      setData((list) => list.filter((c) => c.claim_id !== selected.claim_id));
      setSearchParams({});
      setNotes('');
      setChecked(false);
    } catch (err) {
      setFormError(errorMessage(err));
      if (err.status === 409 || err.status === 404) reload();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Return records" description="Record the hand-over of items whose claim has been approved. The report is then closed." />

      {recorded.length > 0 && (
        <section className="space-y-2" aria-label="Returns recorded in this session">
          {recorded.map((r) => (
            <Alert key={r.return_id} type="success">
              <span className="font-semibold">Returned:</span> “{r.claim.report_title}” to {r.claim.claimant_name} (student ID{' '}
              {r.claim.student_id}) at {formatDateTime(r.returned_at)}. Record <code className="text-xs">{r.return_id}</code>.
            </Alert>
          ))}
        </section>
      )}

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : items.length === 0 ? (
        <EmptyState title="No items are waiting for pick-up.">
          Approve a claim in{' '}
          <Link to="/admin/claims" className="font-semibold text-indigo-700 underline">
            Review claims
          </Link>{' '}
          first.
        </EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className="card p-2" aria-label="Items awaiting pick-up">
            <h2 className="px-3 py-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Awaiting pick-up ({items.length})</h2>
            <ul className="space-y-1">
              {items.map((c) => (
                <li key={c.claim_id}>
                  <button
                    type="button"
                    onClick={() => select(c.claim_id)}
                    aria-current={selected?.claim_id === c.claim_id ? 'true' : undefined}
                    className={`w-full rounded-lg px-3 py-2.5 text-left text-sm ${
                      selected?.claim_id === c.claim_id ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="block truncate font-semibold text-slate-900">{c.report_title}</span>
                    <span className="block text-slate-600">
                      {c.claimant_name} · approved {formatDateTime(c.reviewed_at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {selected && (
            <form onSubmit={handleSubmit} className="card space-y-5 p-5 sm:p-6" noValidate>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selected.report_title}</h2>
                <p className="text-sm text-slate-600">
                  {selected.report?.category} · {selected.report?.location} ·{' '}
                  <Link to={`/reports/${selected.report_id}`} className="text-indigo-700 hover:underline">
                    view report
                  </Link>
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Recipient</h3>
                <dl className="divide-y divide-slate-100">
                  <Row label="Full name">{selected.claimant_name}</Row>
                  <Row label="Student ID">{selected.student_id}</Row>
                  <Row label="Phone">{selected.phone_number}</Row>
                  <Row label="Return time">Recorded automatically when you confirm</Row>
                </dl>
              </div>

              <Field label="Hand-over notes" hint="e.g. Verified physical student ID card at Room A.102.">
                {(a11y) => (
                  <textarea {...a11y} rows={3} maxLength={500} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={submitting} />
                )}
              </Field>

              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  disabled={submitting}
                />
                I checked the recipient&apos;s student ID card ({selected.student_id}) and handed the item over.
              </label>

              <Alert type="error">{formError}</Alert>

              <div className="flex justify-end">
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting && <Spinner className="h-4 w-4 text-white" />}
                  {submitting ? 'Saving…' : 'Record return'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
