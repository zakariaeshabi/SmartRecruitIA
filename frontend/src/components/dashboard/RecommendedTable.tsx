import { ArrowDownWideNarrow, ArrowUpNarrowWide, Sparkles } from "lucide-react";
import Avatar from "../Avatar";
import StatusPill from "./StatusPill";
import { STATUS_META, type TopCandidate } from "../../dashboardTypes";

interface RecommendedTableProps {
  rows: TopCandidate[];
  totalCount: number;
  statusFilter: string;
  onStatusFilter: (value: string) => void;
  sortDesc: boolean;
  onToggleSort: () => void;
  onSelect: (candidate: TopCandidate) => void;
}

const fillClass = (score: number) =>
  score >= 70 ? "" : score >= 40 ? " mid" : " low";

export default function RecommendedTable({
  rows,
  totalCount,
  statusFilter,
  onStatusFilter,
  sortDesc,
  onToggleSort,
  onSelect,
}: RecommendedTableProps) {
  return (
    <section className="sr-card" aria-labelledby="reco-title">
      <header className="sr-card-head">
        <h3 id="reco-title">
          <Sparkles size={20} aria-hidden="true" /> Candidats recommandés par
          l'IA
        </h3>
        <div className="sr-table-tools">
          <select
            className="sr-mini-select"
            aria-label="Filtrer par statut"
            value={statusFilter}
            onChange={(e) => onStatusFilter(e.target.value)}
          >
            <option value="ALL">Tous les statuts</option>
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
          <button
            className="sr-mini-btn"
            onClick={onToggleSort}
            aria-label="Inverser le tri par score"
          >
            {sortDesc ? (
              <ArrowDownWideNarrow size={15} />
            ) : (
              <ArrowUpNarrowWide size={15} />
            )}{" "}
            Score
          </button>
        </div>
      </header>

      {totalCount === 0 ? (
        <div className="sr-empty">
          Aucune analyse IA pour le moment. Lancez une analyse depuis « Analyse
          IA ».
        </div>
      ) : rows.length === 0 ? (
        <div className="sr-empty">
          Aucun candidat ne correspond à votre recherche ou à ce filtre.
        </div>
      ) : (
        <table className="sr-table">
          <thead>
            <tr>
              <th>Candidat</th>
              <th>Poste</th>
              <th>Compatibilité IA</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={`${r.candidateId}-${r.offer}`}
                className="sr-row"
                tabIndex={0}
                onClick={() => onSelect(r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onSelect(r);
                }}
              >
                <td data-label="Candidat">
                  <span className="sr-person">
                    <Avatar name={r.candidate} />
                    {r.candidate}
                  </span>
                </td>
                <td data-label="Poste">{r.offer}</td>
                <td data-label="Compatibilité IA">
                  <div className="sr-score">
                    <div
                      className="sr-track"
                      role="progressbar"
                      aria-valuenow={r.score}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Compatibilité ${r.score} %`}
                    >
                      <div
                        className={"sr-fill" + fillClass(r.score)}
                        style={{ width: `${r.score}%` }}
                      />
                    </div>
                    <b>{r.score} %</b>
                  </div>
                </td>
                <td data-label="Statut">
                  <StatusPill status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
