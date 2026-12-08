import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}

export default function CandidatesPagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
  onPageSize,
}: Props) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  const pages = Array.from(
    { length: Math.min(5, pageCount) },
    (_, i) => start + i,
  );
  return (
    <nav className="of-pagination" aria-label="Pagination des candidats">
      <span className="of-count">
        {from} – {to} sur {total} candidat{total > 1 ? "s" : ""}
      </span>
      <div className="of-pages">
        <label className="sr-sr-only" htmlFor="cd-page-size">
          Candidats par page
        </label>
        <select
          id="cd-page-size"
          className="sr-mini-select"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {[10, 20, 50].map((n) => (
            <option key={n} value={n}>
              {n} par page
            </option>
          ))}
        </select>
        {pageCount > 1 && (
          <>
            <button
              className="of-page"
              aria-label="Page précédente"
              disabled={page === 1}
              onClick={() => onPage(page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            {pages.map((p) => (
              <button
                key={p}
                className={"of-page" + (p === page ? " active" : "")}
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p}`}
                onClick={() => onPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              className="of-page"
              aria-label="Page suivante"
              disabled={page === pageCount}
              onClick={() => onPage(page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
