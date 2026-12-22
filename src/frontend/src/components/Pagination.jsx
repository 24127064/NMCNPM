// Pagination (PA3 S03 control 7): Previous, Next and page numbers, only when there is more than one page.

/** Page numbers to show, with '…' gaps: 1 … 4 5 6 … 12 */
export function pageItems(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);
  if (start > 2) items.push('…');
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push('…');
  items.push(totalPages);
  return items;
}

export default function Pagination({ page, totalPages, onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;
  const base = 'min-w-9 rounded-lg px-3 py-2 text-sm font-medium';

  return (
    <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Pagination">
      <button
        type="button"
        className={`${base} text-slate-700 hover:bg-slate-100 disabled:opacity-40`}
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
      >
        ‹ Previous
      </button>
      {pageItems(page, totalPages).map((item, index) =>
        item === '…' ? (
          <span key={`gap-${index}`} className="px-2 text-slate-400" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPageChange(item)}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`Page ${item}`}
            className={`${base} ${item === page ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
          >
            {item}
          </button>
        ),
      )}
      <button
        type="button"
        className={`${base} text-slate-700 hover:bg-slate-100 disabled:opacity-40`}
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
      >
        Next ›
      </button>
    </nav>
  );
}
