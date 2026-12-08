import { ChevronLeft, ChevronRight } from "lucide-react";

interface OffersPaginationProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
}

export default function OffersPagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
}: OffersPaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  const pages = Array.from(
    { length: Math.min(5, pageCount) },
    (_, i) => start + i,
  );

  return (
    <nav className="of-pagination" aria-label="Pagination des offres">
      <span className="of-count">
        {from} – {to} sur {total} offre{total > 1 ? "s" : ""}
      </span>
      {pageCount > 1 && (
        <div className="of-pages">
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
        </div>
      )}
    </nav>
  );
}
