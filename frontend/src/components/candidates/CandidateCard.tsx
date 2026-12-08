import { BriefcaseBusiness, Clock, MapPin } from "lucide-react";
import Avatar from "../Avatar";
import CandidateScore from "./CandidateScore";
import CandidateStatusBadge from "./CandidateStatusBadge";
import CandidateActionsMenu, {
  type CandidateAction,
} from "./CandidateActionsMenu";
import { formatDate, type CandidateView } from "../../candidatesTypes";

interface Props {
  candidate: CandidateView;
  selected: boolean;
  onToggle: (id: number) => void;
  onOpen: (candidate: CandidateView) => void;
  onAction: (action: CandidateAction, candidate: CandidateView) => void;
}

export default function CandidateCard({
  candidate: c,
  selected,
  onToggle,
  onOpen,
  onAction,
}: Props) {
  return (
    <article className="sr-card cd-card">
      <div className="cd-card-top">
        <input
          type="checkbox"
          className="cd-check"
          aria-label={`Sélectionner ${c.fullName}`}
          checked={selected}
          onChange={() => onToggle(c.id)}
        />
        <span className="sr-person cd-person">
          <Avatar name={c.fullName} size={42} />
          <span>
            {c.fullName}
            <small>{c.jobTitle ?? c.email}</small>
          </span>
        </span>
        <CandidateActionsMenu candidate={c} onAction={onAction} />
      </div>
      <div className="cd-meta">
        {c.location && (
          <span>
            <MapPin size={15} aria-hidden="true" />
            {c.location}
          </span>
        )}
        {c.experienceYears !== null && (
          <span>
            <Clock size={15} aria-hidden="true" />
            {c.experienceYears} an{c.experienceYears > 1 ? "s" : ""}
          </span>
        )}
        {c.bestOffer && (
          <span>
            <BriefcaseBusiness size={15} aria-hidden="true" />
            {c.bestOffer}
          </span>
        )}
      </div>
      <CandidateScore score={c.bestScore} />
      <div className="cd-card-top">
        <CandidateStatusBadge status={c.status} />
        <span className="cd-none" style={{ marginLeft: "auto" }}>
          {formatDate(c.createdAt)}
        </span>
      </div>
      <button
        className="sr-ghost"
        onClick={() => onOpen(c)}
        aria-label={`Consulter le profil de ${c.fullName}`}
      >
        Voir le profil
      </button>
    </article>
  );
}
