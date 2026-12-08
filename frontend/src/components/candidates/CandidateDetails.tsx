import { useCallback, useEffect, useState } from "react";
import {
  CalendarPlus,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Sparkles,
} from "lucide-react";
import Avatar from "../Avatar";
import Modal from "../Modal";
import CandidateScore from "./CandidateScore";
import CandidateStatusBadge from "./CandidateStatusBadge";
import { api } from "../../api/client";
import { toast } from "../../toast";
import {
  STATUS_ORDER,
  formatDate,
  statusLabel,
  type AnalysisView,
  type CandidateView,
  type OfferOption,
  type ResumeView,
} from "../../candidatesTypes";

interface AnalysisResult {
  summary?: string;
  strengths?: string[];
  gaps?: string[];
}

function parse(json: string): AnalysisResult {
  try {
    return JSON.parse(json) as AnalysisResult;
  } catch {
    return {};
  }
}

interface Props {
  candidate: CandidateView | null;
  offers: OfferOption[];
  onClose: () => void;
  onEdit: (candidate: CandidateView) => void;
  onChanged: () => void;
}

function CandidateDetailsContent({
  candidate,
  offers,
  onClose,
  onEdit,
  onChanged,
}: Props) {
  const id = candidate?.id ?? null;
  const [analyses, setAnalyses] = useState<AnalysisView[]>([]);
  const [resumes, setResumes] = useState<ResumeView[]>([]);
  const [offerId, setOfferId] = useState<number | "">(candidate?.bestOfferId ?? offers[0]?.id ?? "");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [extraction, setExtraction] = useState<{
    fields: Record<string, string>;
    proofs: Record<string, string>;
  } | null>(null);

  const loadExtras = useCallback(async () => {
    if (id === null) return;
    try {
      const [a, r]: [AnalysisView[], ResumeView[]] = await Promise.all([
        api.get(`/api/candidates/${id}/analyses`),
        api.get(`/api/candidates/${id}/resumes`),
      ]);
      setAnalyses(a);
      setResumes(r);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Chargement impossible",
        "error",
      );
    }
  }, [id]);

  useEffect(() => {
    if (id === null) return;
    let active = true;
    Promise.all([api.get("/api/candidates/" + id + "/analyses"), api.get("/api/candidates/" + id + "/resumes")])
      .then(([a,r]: [AnalysisView[],ResumeView[]]) => {if (active) {setAnalyses(a);setResumes(r);}})
      .catch((e: Error) => {if (active) toast(e.message, "error");});
    return () => {active = false;};
  }, [id]);

  if (!candidate) return null;

  async function changeStatus(status: string) {
    try {
      await api.put(`/api/candidates/${id}/status`, { status });
      toast("Le statut du candidat a été mis à jour.");
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action impossible", "error");
    }
  }

  async function schedule() {
    if (offerId === "" || !when) {
      toast("Choisissez une offre et une date.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/api/interviews", {
        offerId,
        candidateId: id,
        startsAt: when,
      });
      toast(
        "Entretien proposé. Le candidat inscrit peut confirmer depuis son espace.",
      );
      setWhen("");
      onChanged();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Planification impossible",
        "error",
      );
    }
    setBusy(false);
  }

  async function uploadResume(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await api.upload(`/api/candidates/${id}/resumes`, file);
      toast("CV importé avec succès");
      await loadExtras();
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Import impossible", "error");
    }
    e.target.value = "";
  }

  return (
    <Modal open title="Fiche candidat" onClose={onClose} wide>
      <div className="sr-detail-head">
        <Avatar name={candidate.fullName} size={60} />
        <div style={{ flex: 1 }}>
          <h3>{candidate.fullName}</h3>
          <CandidateStatusBadge status={candidate.status} />
        </div>
        <button className="sr-ghost" onClick={() => onEdit(candidate)}>
          <Pencil size={16} aria-hidden="true" /> Modifier
        </button>
      </div>

      <div className="sr-detail-grid">
        <div>
          <small>Poste recherché</small>
          {candidate.jobTitle ?? "Non renseigné"}
        </div>
        <div>
          <small>Expérience</small>
          {candidate.experienceYears === null
            ? "Non renseignée"
            : `${candidate.experienceYears} an(s)`}
        </div>
        <div>
          <small>
            <Mail size={12} aria-hidden="true" /> E-mail
          </small>
          {candidate.email}
        </div>
        <div>
          <small>
            <Phone size={12} aria-hidden="true" /> Téléphone
          </small>
          {candidate.phone ?? "Non renseigné"}
        </div>
        <div>
          <small>
            <MapPin size={12} aria-hidden="true" /> Localisation
          </small>
          {candidate.location ?? "Non renseignée"}
        </div>
        <div>
          <small>Candidature</small>
          {formatDate(candidate.createdAt)}
        </div>
      </div>

      <div className="sr-field">
        <label htmlFor="cd-status">Modifier le statut</label>
        <select
          id="cd-status"
          value={candidate.status}
          onChange={(e) => changeStatus(e.target.value)}
        >
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      <h4 className="cd-section">
        <Sparkles size={18} aria-hidden="true" /> Analyses IA
      </h4>
      {analyses.length === 0 ? (
        <p className="cd-none">
          Aucune analyse. Lancez-en une depuis la page « Analyse IA » une fois
          un CV importé.
        </p>
      ) : (
        analyses.map((a) => {
          const r = parse(a.resultJson);
          return (
            <details className="cd-analysis" key={a.offerId}>
              <summary>
                <span>{a.offer}</span>
                <CandidateScore score={a.score} />
              </summary>
              {r.summary && <p>{r.summary}</p>}
              {r.strengths && r.strengths.length > 0 && (
                <>
                  <strong>Points forts</strong>
                  <ul className="sr-detail-list">
                    {r.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </>
              )}
              {r.gaps && r.gaps.length > 0 && (
                <>
                  <strong>Éléments à vérifier</strong>
                  <ul className="sr-detail-list">
                    {r.gaps.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </>
              )}
            </details>
          );
        })
      )}
      <p className="sr-note">
        Analyses générées par l'IA à partir du CV. La décision finale appartient
        au recruteur.
      </p>

      <h4>Notes internes</h4>
      <p className="pre-wrap">
        {candidate.notes ||
          "Aucune note enregistrée. Utilisez Modifier pour en ajouter."}
      </p>
      <h4 className="cd-section">
        <FileText size={18} aria-hidden="true" /> CV
      </h4>
      {resumes.length === 0 ? (
        <p className="cd-none">Aucun CV importé.</p>
      ) : (
        <ul className="sr-detail-list">
          {resumes.map((r) => (
            <li key={r.id}>
              <strong>{r.fileName}</strong> ({r.textLength} caractères){" "}
              <button
                className="text-button"
                onClick={() =>
                  api
                    .download(r.id, r.fileName)
                    .catch((e: Error) => toast(e.message, "error"))
                }
              >
                Télécharger
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="file"
        accept=".pdf,.docx"
        onChange={uploadResume}
        aria-label="Importer un CV pour ce candidat"
      />

      <button
        className="sr-ghost"
        disabled={busy || !resumes.length}
        onClick={async () => {
          setBusy(true);
          try {
            setExtraction(
              await api.post("/api/candidates/" + id + "/extract", {}),
            );
          } catch (e) {
            toast(
              e instanceof Error ? e.message : "Extraction impossible",
              "error",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Extraire les coordonnées avec l’IA
      </button>
      {extraction && (
        <div className="analysis-result">
          <h4>Informations présentes dans le CV</h4>
          {Object.entries(extraction.fields).length ? (
            Object.entries(extraction.fields).map(([key, value]) => (
              <p key={key}>
                <strong>
                  {key} : {value}
                </strong>
                <br />
                Preuve : « {extraction.proofs[key]} »
              </p>
            ))
          ) : (
            <p>Aucune information suffisamment justifiée n’a été extraite.</p>
          )}
          <button
            className="sr-primary"
            disabled={busy || !Object.keys(extraction.fields).length}
            onClick={async () => {
              setBusy(true);
              try {
                await api.put(
                  "/api/candidates/" + id + "/details",
                  extraction.fields,
                );
                toast("Coordonnées vérifiées enregistrées.");
                setExtraction(null);
                onChanged();
              } catch (e) {
                toast(
                  e instanceof Error ? e.message : "Enregistrement impossible",
                  "error",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Appliquer ces informations au candidat
          </button>
        </div>
      )}
      <h4 className="cd-section">
        <CalendarPlus size={18} aria-hidden="true" /> Planifier un entretien
      </h4>
      <div className="of-two">
        <div className="sr-field">
          <label htmlFor="cd-offer">Offre</label>
          <select
            id="cd-offer"
            value={offerId}
            onChange={(e) =>
              setOfferId(e.target.value === "" ? "" : Number(e.target.value))
            }
          >
            <option value="">Choisir...</option>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>
        <div className="sr-field">
          <label htmlFor="cd-when">Date et heure</label>
          <input
            id="cd-when"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </div>
      </div>
      <div className="sr-actions">
        <button
          className="sr-ghost"
          disabled={busy || offerId === ""}
          onClick={async () => {
            setBusy(true);
            try {
              await api.post("/api/applications", {
                offerId,
                candidateId: id,
                source:
                  candidate.source === "DIRECT"
                    ? "MANUAL"
                    : (candidate.source ?? "UNKNOWN"),
              });
              toast("Candidat associé à l’offre.");
              onChanged();
            } catch (e) {
              toast(
                e instanceof Error ? e.message : "Association impossible",
                "error",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Associer à l’offre
        </button>
        <button className="sr-primary" disabled={busy} onClick={schedule}>
          <CalendarPlus size={17} aria-hidden="true" /> Proposer ce créneau
        </button>
      </div>
    </Modal>
  );
}
export default function CandidateDetails(props: Props) {
  return props.candidate ? <CandidateDetailsContent key={props.candidate.id} {...props} /> : null;
}
