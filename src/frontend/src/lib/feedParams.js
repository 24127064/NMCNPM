// The Home feed keeps its search, filters and page in the URL (/?q=wallet&category=Keys&page=2),
// so the navbar search bar / filter panel and the Home page stay in sync and links can be shared.
export const FILTER_KEYS = ['type', 'category', 'location', 'color'];

export function readFeedParams(searchParams) {
  const page = Number.parseInt(searchParams.get('page') || '1', 10);
  const params = { q: (searchParams.get('q') || '').trim(), page: Number.isFinite(page) && page > 0 ? page : 1 };
  FILTER_KEYS.forEach((key) => {
    params[key] = searchParams.get(key) || '';
  });
  return params;
}

/** Builds "?q=..&type=.." from a params object, dropping empty values and page 1. */
export function buildFeedSearch(params) {
  const search = new URLSearchParams();
  if (params.q && params.q.trim()) search.set('q', params.q.trim());
  FILTER_KEYS.forEach((key) => {
    if (params[key]) search.set(key, params[key]);
  });
  if (params.page && params.page > 1) search.set('page', String(params.page));
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const countActiveFilters = (params) => FILTER_KEYS.filter((key) => params[key]).length;
