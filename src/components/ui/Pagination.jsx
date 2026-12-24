export function Pagination({ page, pageCount, onPageChange, className = '' }) {
  if (pageCount <= 1) return null;
  return (
    <nav className={`flex items-center justify-end gap-2 ${className}`.trim()} aria-label="Pagination">
      <button
        type="button"
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>
      <span className="text-sm text-slate-600">{page} / {pageCount}</span>
      <button
        type="button"
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
