// S03 Home (UC-03, UC-06, UC-08, UC-09, UC-12): "Suggested matches" above a paginated feed of
// Available reports (20 per page, newest first). Search keyword, filters and page live in the URL.
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import Pagination from '../components/Pagination';
import ReportCard from '../components/ReportCard';
import SuggestedMatches from '../components/SuggestedMatches';
import { Alert, EmptyState, ErrorState, LoadingBlock } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { FEED_PAGE_SIZE } from '../lib/constants';
import { buildFeedSearch, countActiveFilters, FILTER_KEYS, readFeedParams } from '../lib/feedParams';
import { useAsync, useFlash } from '../lib/useAsync';
import { reportsApi } from '../services/api';

const FILTER_LABELS = { type: 'Type', category: 'Category', location: 'Location', color: 'Colour' };

export default function HomePage() {
  const { isStudent } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [flash, clearFlash] = useFlash(location);
  const params = readFeedParams(searchParams);
  const { q, page, type, category, location: place, color } = params;

  // FR-08: suggestions for the current student; an empty list hides the section (AC08.2, AC08.3).
  const suggestions = useAsync(() => (isStudent ? reportsApi.suggestions() : { items: [] }), [isStudent]);

  // FR-06 / FR-09 / FR-15
  const feed = useAsync(
    () => reportsApi.list({ page, size: FEED_PAGE_SIZE, q: q || undefined, type, category, location: place, color }),
    [page, q, type, category, place, color],
  );

  const go = (next) => navigate(`/${buildFeedSearch({ ...params, ...next })}`);
  const changePage = (nextPage) => {
    go({ page: nextPage });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const activeFilters = countActiveFilters(params);
  const narrowed = Boolean(q) || activeFilters > 0;
  const items = feed.data?.items || [];
  const totalItems = feed.data?.total_items ?? 0;

  return (
    <div className="space-y-6">
      <Alert type="success" onClose={clearFlash}>
        {flash}
      </Alert>

      {!suggestions.loading && !suggestions.error && <SuggestedMatches items={suggestions.data?.items} />}

      <section aria-labelledby="feed-title" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="feed-title" className="text-2xl font-bold tracking-tight text-slate-900">
              {q ? <>Results for “{q}”</> : 'Latest reports'}
            </h1>
            <p className="text-sm text-slate-600">
              {feed.loading ? 'Loading reports…' : `${totalItems} available report${totalItems === 1 ? '' : 's'}`}
            </p>
          </div>
          {narrowed && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {q && (
                <button type="button" className="rounded-full bg-slate-200 px-3 py-1 text-slate-700 hover:bg-slate-300" onClick={() => go({ q: '', page: 1 })}>
                  “{q}” ×
                </button>
              )}
              {FILTER_KEYS.filter((k) => params[k]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className="rounded-full bg-indigo-100 px-3 py-1 text-indigo-800 hover:bg-indigo-200"
                  onClick={() => go({ [k]: '', page: 1 })}
                  aria-label={`Remove filter ${FILTER_LABELS[k]}: ${params[k]}`}
                >
                  {FILTER_LABELS[k]}: {params[k]} ×
                </button>
              ))}
              <Link to="/" className="font-medium text-indigo-700 hover:underline">
                Clear all
              </Link>
            </div>
          )}
        </div>

        {feed.loading ? (
          <LoadingBlock label="Loading reports… (the server may take a moment to wake up)" />
        ) : feed.error ? (
          <ErrorState message={feed.error} onRetry={feed.reload} />
        ) : items.length === 0 ? (
          <EmptyState title="There is not any available report">
            {narrowed ? 'Try another keyword or clear the filters.' : 'Be the first to post a lost or found item.'}
          </EmptyState>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((report) => (
                <li key={report.report_id}>
                  <ReportCard report={report} />
                </li>
              ))}
            </ul>
            <Pagination page={feed.data.page} totalPages={feed.data.total_pages} onPageChange={changePage} />
          </>
        )}
      </section>
    </div>
  );
}
