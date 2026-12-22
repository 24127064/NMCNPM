// S10 Admin: review claims (UC-14, FR-12, DR-04). One claim at a time next to the finder's
// verification question and private answer, with Approve / Reject and previous / next navigation.
// Approving runs an atomic transaction on the server: the report becomes Awaiting Pickup and the
// other Pending claims of the same report are rejected.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, EmptyState, ErrorState, LoadingBlock, PageHeader, StatusBadge } from '../../components/ui';
import { errorMessage } from '../../lib/apiClient';
import { CLAIM_STATUSES } from '../../lib/constants';
import { formatDateTime } from '../../lib/dates';
import { useAsync } from '../../lib/useAsync';
import { claimsApi } from '../../services/api';

const TABS = [...CLAIM_STATUSES, 'All'];

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="col-span-2 break-words font-medium text-slate-900">{children || '—'}</dd>
    </div>
  );
}

export default function ReviewClaimsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.includes(searchParams.get('status')) ? searchParams.get('status') : 'Pending';
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { type, text, claimId? }

  const { data, loading, error, reload } = useAsync(
    () => claimsApi.list({ status: tab === 'All' ? undefined : tab }).then((r) => r.items),
    [tab],
  );
  const claims = data || [];

  // Keep the index inside the list when it shrinks after a review.
  useEffect(() => {
    if (index > 0 && index >= claims.length) setIndex(Math.max(0, claims.length - 1));
  }, [claims.length, index]);

  const claim = claims[index];

  function selectTab(name) {
    setIndex(0);
    setResult(null);
    setSearchParams(name === 'Pending' ? {} : { status: name });
  }

  async function review(decision) {
    if (!claim) return;
    const verb = decision === 'Approved' ? 'Approve' : 'Reject';
    const extra =
      decision === 'Approved'
        ? '\n\nThe item becomes "Awaiting Pickup" and every other pending claim for it is rejected.'
        : '';
    if (!window.confirm(`${verb} the claim from ${claim.claimant_name}?${extra}`)) return;

    setBusy(true);
    setResult(null);
    try {
      const res = await claimsApi.review(claim.claim_id, decision);
      setResult({
        type: 'success',
        claimId: decision === 'Approved' ? res.claim_id : null,
        text:
          decision === 'Approved'
            ? `Claim approved. “${claim.report_title}” is now ${res.report_status}; other pending claims were rejected.`
            : `Claim from ${claim.claimant_name} rejected.`,
      });
      reload();
    } catch (err) {
      setResult({ type: 'error', text: errorMessage(err) });
      reload(); // the claim or report may have changed meanwhile (HTTP 409)
    } finally {
      setBusy(false);
    }
  }

  const tabClass = (name) =>
    `rounded-full px-3 py-1.5 text-sm font-semibold ${tab === name ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`;

  return (
    <div className="space-y-5">
      <PageHeader title="Review claims" description="Compare each claimant's answer with the finder's private answer before approving." />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Claim status">
        {TABS.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} className={tabClass(name)} onClick={() => selectTab(name)}>
            {name}
          </button>
        ))}
      </div>

      {result && (
        <Alert type={result.type} onClose={() => setResult(null)}>
          {result.text}{' '}
          {result.claimId && (
            <Link to={`/admin/returns?claim=${result.claimId}`} className="font-semibold underline">
              Record the hand-over ›
            </Link>
          )}
        </Alert>
      )}

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !claim ? (
        <EmptyState title={tab === 'Pending' ? 'No claims are waiting for review.' : 'No claims in this list.'} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="btn-secondary" onClick={() => setIndex((i) => i - 1)} disabled={index === 0 || busy}>
              ‹ Previous
            </button>
            <p className="text-sm font-medium text-slate-600" aria-live="polite">
              Claim {index + 1} of {claims.length}
            </p>
            <button type="button" className="btn-secondary" onClick={() => setIndex((i) => i + 1)} disabled={index >= claims.length - 1 || busy}>
              Next ›
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5" aria-labelledby="finder-title">
              <h2 id="finder-title" className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Found item (finder)
              </h2>
              <Link to={`/reports/${claim.report_id}`} className="text-lg font-semibold text-slate-900 hover:text-indigo-700">
                {claim.report_title || 'Deleted report'}
              </Link>
              <dl className="mt-3 divide-y divide-slate-100">
                <Row label="Verification question">{claim.verification_question}</Row>
                <div className="grid grid-cols-3 gap-2 rounded-lg bg-amber-50 px-2 py-2 text-sm">
                  <dt className="text-amber-800">Finder&apos;s private answer</dt>
                  <dd className="col-span-2 break-words font-semibold text-amber-950">{claim.verification_answer || '—'}</dd>
                </div>
              </dl>
            </section>

            <section className="card p-5" aria-labelledby="claimant-title">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="claimant-title" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Claim
                </h2>
                <StatusBadge status={claim.status} />
              </div>
              <dl className="divide-y divide-slate-100">
                <div className="grid grid-cols-3 gap-2 rounded-lg bg-indigo-50 px-2 py-2 text-sm">
                  <dt className="text-indigo-800">Claimant&apos;s answer</dt>
                  <dd className="col-span-2 whitespace-pre-line break-words font-semibold text-indigo-950">{claim.answer}</dd>
                </div>
                <Row label="Full name">{claim.claimant_name}</Row>
                <Row label="Student ID">{claim.student_id}</Row>
                <Row label="Phone">{claim.phone_number}</Row>
                <Row label="Submitted">{formatDateTime(claim.created_at)}</Row>
                {claim.reviewed_at && <Row label="Reviewed">{formatDateTime(claim.reviewed_at)}</Row>}
              </dl>
              {claim.photo_url && (
                <a href={claim.photo_url} target="_blank" rel="noreferrer" className="mt-3 block overflow-hidden rounded-lg border border-slate-200">
                  <img src={claim.photo_url} alt="Supporting photo from the claimant" className="max-h-64 w-full object-contain bg-slate-50" />
                </a>
              )}
            </section>
          </div>

          {claim.status === 'Pending' ? (
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn-danger" onClick={() => review('Rejected')} disabled={busy}>
                Reject
              </button>
              <button type="button" className="btn-success" onClick={() => review('Approved')} disabled={busy}>
                Approve
              </button>
            </div>
          ) : (
            claim.status === 'Approved' && (
              <div className="flex justify-end">
                <Link to={`/admin/returns?claim=${claim.claim_id}`} className="btn-primary">
                  Record hand-over
                </Link>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
