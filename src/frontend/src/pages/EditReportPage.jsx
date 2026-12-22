// S08 Edit report (UC-10, FR-10): the S04 form pre-filled with the report. Only the owner can edit,
// and only while the report is Available (the API answers 403 / 409 otherwise).
import { Link, useNavigate, useParams } from 'react-router';
import ReportForm from '../components/ReportForm';
import { Alert, ErrorState, LoadingBlock, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { toDateInputValue } from '../lib/dates';
import { isEditable, isOwner } from '../lib/reports';
import { useAsync } from '../lib/useAsync';
import { reportsApi } from '../services/api';

function toFormValues(report) {
  return {
    type: report.type,
    title: report.title || '',
    category: report.category || '',
    color: report.color || '',
    location: report.location || '',
    date: toDateInputValue(report.date),
    description: report.description || '',
    photo: { file: null, url: report.photo_url || null },
    verification_question: report.verification_question || '',
    // NFR-06: the saved answer is never sent to the browser, so it has to be typed again.
    verification_answer: '',
  };
}

export default function EditReportPage() {
  const { reportId } = useParams();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const { data: report, loading, error, reload } = useAsync(() => reportsApi.get(reportId), [reportId]);

  async function handleSubmit(payload) {
    await reportsApi.update(reportId, payload);
    navigate(`/reports/${reportId}`, { state: { flash: 'Your changes have been saved.' } });
  }

  let body;
  if (loading) body = <LoadingBlock />;
  else if (error) body = <ErrorState message={error} onRetry={reload} />;
  else if (!isOwner(report, currentUser)) body = <Alert type="error">You can only edit your own reports.</Alert>;
  else if (!isEditable(report))
    body = <Alert type="warning">Only Available reports can be edited. This report is “{report.status}”.</Alert>;
  else
    body = (
      <div className="card p-5 sm:p-8">
        <ReportForm
          key={report.report_id}
          initialValues={toFormValues(report)}
          onSubmit={handleSubmit}
          submitLabel="Save changes"
          typeLocked
          answerHint="For privacy the saved answer is never shown. Type it again (or a new one) to save your changes."
          onCancel={() => navigate(`/reports/${reportId}`)}
        />
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl">
      <Link to={`/reports/${reportId}`} className="mb-4 inline-block text-sm font-medium text-indigo-700 hover:underline">
        ‹ Back to report
      </Link>
      <PageHeader title="Edit report" description="Update the details of your report." />
      {body}
    </div>
  );
}
