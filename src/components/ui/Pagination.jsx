export function Pagination({ page, pageCount, onPageChange, className = '' }) {
  if (pageCount <= 1) return null;
  return (
    <nav className={`flex items-center justify-end gap-2 ${className}`.trim()} aria-label="Pagination">
      <button
        type="button"
        className="btn ghost"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>
      <span className="muted">{page} / {pageCount}</span>
      <button
        type="button"
        className="btn ghost"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
