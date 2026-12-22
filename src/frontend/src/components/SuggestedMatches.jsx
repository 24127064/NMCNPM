// SuggestedMatchesView (PA3 S03 control 5, FR-08): at most 5 cards, hidden when there is nothing
// to show (AC08.2, AC08.3).
import { Link } from 'react-router';
import { MAX_SUGGESTIONS } from '../lib/constants';
import { PhotoPlaceholder, TypeBadge } from './ui';

const ATTRIBUTE_LABELS = { category: 'Category', location: 'Location', color: 'Colour', keyword: 'Keywords' };

export default function SuggestedMatches({ items, title = 'Suggested matches', description }) {
  if (!items || items.length === 0) return null;
  const shown = items.slice(0, MAX_SUGGESTIONS);

  return (
    <section aria-labelledby="suggested-matches-title" className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 sm:p-5">
      <div className="mb-3">
        <h2 id="suggested-matches-title" className="text-lg font-semibold text-slate-900">
          {title}
        </h2>
        <p className="text-sm text-slate-600">
          {description || 'Reports that look similar to the items you have posted.'}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {shown.map((match) => (
          <li key={match.match_id || match.report_id}>
            <Link
              to={`/reports/${match.report_id}`}
              className="card flex h-full flex-col overflow-hidden transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-indigo-600"
              data-testid="suggested-match"
            >
              <div className="relative aspect-[16/10] bg-slate-100">
                {match.photo_url ? (
                  <img src={match.photo_url} alt={match.title} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <PhotoPlaceholder className="h-full w-full" />
                )}
                <span className="absolute right-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-xs font-bold text-indigo-700 shadow-sm">
                  {Math.round(match.similarity_score)}% match
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="line-clamp-2 text-sm font-semibold text-slate-900">{match.title}</h3>
                  <TypeBadge type={match.type} />
                </div>
                <p className="text-xs text-slate-600">
                  {match.location} · {match.color}
                </p>
                {match.matched_attributes?.length > 0 && (
                  <p className="mt-auto flex flex-wrap gap-1 pt-1">
                    {match.matched_attributes.map((attr) => (
                      <span key={attr} className="rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-medium text-indigo-800">
                        {ATTRIBUTE_LABELS[attr] || attr}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
