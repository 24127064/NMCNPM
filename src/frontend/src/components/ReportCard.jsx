// One report in the Home feed (PA3 S03 control 6, AC06.1): name, type, location and photo if attached.
import { Link } from 'react-router';
import { formatDate } from '../lib/dates';
import { PhotoPlaceholder, StatusBadge, TypeBadge } from './ui';

export default function ReportCard({ report, showStatus = false }) {
  return (
    <Link
      to={`/reports/${report.report_id}`}
      className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-indigo-600"
      data-testid="report-card"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        {report.photo_url ? (
          <img
            src={report.photo_url}
            alt={report.title}
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <PhotoPlaceholder className="h-full w-full" />
        )}
        <div className="absolute left-2 top-2">
          <TypeBadge type={report.type} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-2 font-semibold text-slate-900">{report.title}</h3>
        <p className="flex items-center gap-1 text-sm text-slate-600">
          <svg className="h-4 w-4 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 21s-7-5.6-7-11a7 7 0 1 1 14 0c0 5.4-7 11-7 11z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          {report.location}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-slate-500">
          <span>
            {report.category} · {formatDate(report.date)}
          </span>
          {showStatus && <StatusBadge status={report.status} />}
        </div>
      </div>
    </Link>
  );
}
