import { useNavigate } from "react-router-dom";
import { CalendarPlus } from "lucide-react";
import Avatar from "../Avatar";
import Modal from "../Modal";
import StatusPill from "./StatusPill";
import { STATUS_META, type TopCandidate } from "../../dashboardTypes";

interface AnalysisResult {
  summary?: string;
  strengths?: string[];
  gaps?: string[];
}

function parseResult(json: string): AnalysisResult {
  try {
    return JSON.parse(json) as AnalysisResult;
  } catch {
    return {};
  }
}

interface CandidateDetailsProps {
  candidate: TopCandidate | null;
  onClose: () => void;
  onStatusChange: (status: string) => void;
}

export default function CandidateDetails({
  candidate,
  onClose,
  onStatusChange,
}: CandidateDetailsProps) {
  const navigate = useNavigate();
  if (!candidate) return null;
  const result = parseResult(candidate.resultJson);

  return (
    <Modal open title="Fiche candidat" onClose={onClose} wide>
      <div className="sr-detail-head">
        <Avatar name={candidate.candidate} size={56} />
        <div>
          <h3>{candidate.candidate}</h3>
          <StatusPill status={candidate.status} />
        </div>
      </div>

      <div className="sr-detail-grid">
        <div>
          <small>Poste visé</small>
          {candidate.offer}
        </div>
        <div>
          <small>Score IA</small>
          <strong>{candidate.score} / 100</strong>
        </div>
        <div>
          <small>E-mail</small>
          {candidate.email || "Non renseigné"}
        </div>
        <div>
          <small>Téléphone</small>
          {candidate.phone || "Non renseigné"}
        </div>
      </div>

      {result.summary && (
        <>
          <h4>Résumé de l'analyse</h4>
          <p>{result.summary}</p>
        </>
      )}
      {result.strengths && result.strengths.length > 0 && (
        <>
          <h4>Points forts</h4>
          <ul className="sr-detail-list">
            {result.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {result.gaps && result.gaps.length > 0 && (
        <>
          <h4>Éléments à vérifier</h4>
          <ul className="sr-detail-list">
            {result.gaps.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </>
      )}
      <p className="sr-note">
        Analyse générée par l'IA à partir du CV : à valider par le recruteur.
      </p>

      <div className="sr-actions">
        <label className="sr-select">
          <span className="sr-sr-only">Modifier le statut</span>
          <select
            value={candidate.status}
            onChange={(e) => onStatusChange(e.target.value)}
          >
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="sr-primary"
          onClick={() => {
            onClose();
            navigate("/interviews");
          }}
        >
          <CalendarPlus size={18} aria-hidden="true" /> Planifier un entretien
        </button>
      </div>
    </Modal>
  );
}
