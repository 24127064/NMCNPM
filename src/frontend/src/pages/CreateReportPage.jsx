// S04 Create report (UC-04, UC-05, FR-04, FR-05). The backend runs the MatchEngine on submit; the
// suggested matches it returns are handed to S05 through navigation state.
import { useNavigate } from 'react-router';
import ReportForm from '../components/ReportForm';
import { PageHeader } from '../components/ui';
import { reportsApi } from '../services/api';

export default function CreateReportPage() {
  const navigate = useNavigate();

  async function handleSubmit(payload) {
    const { report, suggested_matches: matches } = await reportsApi.create(payload);
    navigate(`/reports/${report.report_id}`, {
      state: { flash: 'Your report has been posted.', suggestedMatches: matches || [] },
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Create a report" description="Tell the campus what you lost or found. Fields marked * are required." />
      <div className="card p-5 sm:p-8">
        <ReportForm onSubmit={handleSubmit} submitLabel="Submit" onCancel={() => navigate(-1)} />
      </div>
    </div>
  );
}
