import Avatar from "../Avatar";
import CandidateScore from "./CandidateScore";
import CandidateStatusBadge from "./CandidateStatusBadge";
import CandidateActionsMenu, {
  type CandidateAction,
} from "./CandidateActionsMenu";
import { formatDate, type CandidateView } from "../../candidatesTypes";

interface Props {
  rows: CandidateView[];
  selected: Set<number>;
  onToggle: (id: number) => void;
  onToggleAll: (checked: boolean) => void;
  onOpen: (candidate: CandidateView) => void;
  onAction: (action: CandidateAction, candidate: CandidateView) => void;
}

export default function CandidatesTable({
  rows,
  selected,
  onToggle,
  onToggleAll,
  onOpen,
  onAction,
}: Props) {
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  return (
    <div className="sr-card cd-table-card">
      <div className="cd-table-scroll">
        <table className="sr-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  className="cd-check"
                  aria-label="Sélectionner tous les candidats de la page"
                  checked={allChecked}
                  onChange={(e) => onToggleAll(e.target.checked)}
                />
              </th>
              <th>Candidat</th>
              <th>Poste recherché</th>
              <th>Offre associée</th>
              <th>Expérience</th>
              <th>Compatibilité IA</th>
              <th>Statut</th>
              <th>Candidature</th>
              <th>
                <span className="sr-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr
                key={c.id}
                className="sr-row"
                tabIndex={0}
                aria-label={`Consulter le profil de ${c.fullName}`}
                onClick={() => onOpen(c)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onOpen(c);
                }}
              >
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    className="cd-check"
                    aria-label={`Sélectionner ${c.fullName}`}
                    checked={selected.has(c.id)}
                    onChange={() => onToggle(c.id)}
                  />
                </td>
                <td data-label="Candidat">
                  <span className="sr-person">
                    <Avatar name={c.fullName} />
                    <span className="cd-person">
                      {c.fullName}
                      <small>{c.email}</small>
                    </span>
                  </span>
                </td>
                <td data-label="Poste recherché">{c.jobTitle ?? "—"}</td>
                <td data-label="Offre associée">{c.bestOffer ?? "—"}</td>
                <td data-label="Expérience">
                  {c.experienceYears === null
                    ? "—"
                    : `${c.experienceYears} an${c.experienceYears > 1 ? "s" : ""}`}
                </td>
                <td data-label="Compatibilité IA">
                  <CandidateScore score={c.bestScore} />
                </td>
                <td data-label="Statut">
                  <CandidateStatusBadge status={c.status} />
                </td>
                <td data-label="Candidature">{formatDate(c.createdAt)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <CandidateActionsMenu candidate={c} onAction={onAction} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
