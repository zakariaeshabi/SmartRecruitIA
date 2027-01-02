import InterviewCalendar from "../components/InterviewCalendar";
import { useConversation } from "../hooks/useConversation";
import { useRemote } from "../hooks/useRemote";
import { interviewLabel, downloadInterview } from "../utils/interviews";
import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Heart,
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  Send,
  Sparkles,
  Upload,
  Download,
  ArrowUpRight,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { api } from "../api/client";
import { resumeLimitMb, validateResumeFile } from "../utils/resumeFile";
import { toast } from "../toast";
import { useAuth } from "../context/auth";
import Modal from "../components/Modal";
import { statusLabel } from "../candidatesTypes";
import { normalize } from "../offersTypes";
import type { LayoutContext } from "../layoutContext";
import type { JobOffer, Resume } from "../types";
interface Offer extends JobOffer {
  department: string;
  contractType: string;
  workMode: string;
}
interface Application {
  id: number;
  offerId: number;
  offer: string;
  status: string;
  createdAt: string;
}
interface Interview {
  id: number;
  offerId: number;
  startsAt: string;
  status: string;
  candidateReply?: string;
}
interface Recommendation {
  offerId: number;
  title: string;
  score: number | null;
  summary: string;
  strengths: string[];
  gaps: string[];
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Opération impossible";
}
export function Feedback({
  error,
  loading,
}: {
  error: string;
  loading: boolean;
}) {
  return (
    <>
      {loading && (
        <p role="status" className="muted">
          Chargement des données…
        </p>
      )}
      {error && (
        <div role="alert" className="product-error">
          {error}
        </div>
      )}
    </>
  );
}
interface RecruiterVisibility {
  id: number;
  name: string;
  company: string;
  shared: boolean;
  canUnshare: boolean;
}

function ProfileSharing() {
  const recruiters = useRemote<RecruiterVisibility[]>("/api/candidate/recruiters");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = recruiters.data ?? [];

  async function share(id: number, remove = false) {
    setBusy(true);
    setError("");
    try {
      const path = "/api/candidate/recruiters/" + id + "/profile";
      const result = remove ? await api.del(path) : await api.post(path, {});
      if (!remove) setSelected("");
      toast(result?.message ?? "Partage mis à jour.");
      await recruiters.load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sr-card product-panel profile-sharing">
      <span className="section-tag">VISIBILITÉ DE VOTRE PROFIL</span>
      <h3>Faites-vous connaître des recruteurs</h3>
      <p className="muted">
        Créer un compte ne constitue pas une candidature. Lorsque vous partagez
        votre profil ou postulez à une offre, le recruteur concerné accède à
        votre dossier. Vos coordonnées et vos CV restent synchronisés avec lui.
      </p>
      <form
        className="sharing-actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (selected) share(Number(selected));
        }}
      >
        <select
          aria-label="Recruteur destinataire"
          required
          disabled={busy}
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Choisir un recruteur</option>
          {list.filter((r) => !r.shared).map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}{r.company ? " — " + r.company : ""}
            </option>
          ))}
        </select>
        <button className="sr-primary" disabled={busy || !selected}>
          Partager mon profil et mes CV
        </button>
      </form>
      {list.filter((r) => r.shared).map((r) => (
        <div className="list-row" key={r.id}>
          <span>
            <strong>{r.name}</strong>
            <small>Votre profil est visible par ce recruteur.</small>
            {r.canUnshare === false && (
              <small>Pour retirer ce dossier lié à une candidature, contactez le recruteur.</small>
            )}
          </span>
          {r.canUnshare !== false && (
            <button className="sr-ghost" disabled={busy} onClick={() => share(r.id, true)}>
              Retirer le partage
            </button>
          )}
        </div>
      ))}
      <Feedback error={error || recruiters.error} loading={recruiters.loading} />
    </section>
  );
}

export function CandidateDashboard() {
  const { user } = useAuth();
  const apps = useRemote<Application[]>("/api/candidate/applications", true);
  const interviews = useRemote<Interview[]>("/api/candidate/interviews", true);
  const rec = useRemote<Recommendation[]>("/api/candidate/recommendations");
  const cvs = useRemote<Resume[]>("/api/candidate/resumes");
  const upcoming = (interviews.data ?? []).filter(
    (i) => new Date(i.startsAt) > new Date() && i.status !== "CANCELLED",
  );
  return (
    <div className="product-stack">
      <section className="welcome-banner">
        <span className="section-tag">VOTRE PROCHAIN CHAPITRE</span>
        <h2>Bonjour, {user?.firstName || user?.fullName}.</h2>
        <p>
          Votre parcours avance. Retrouvez vos opportunités et vos prochaines
          étapes.
        </p>
        <Link className="sr-primary" to="/candidate/offers">
          Explorer les offres
          <ArrowUpRight size={18} />
        </Link>
      </section>
      <section className="sr-card product-panel flow-controls">
        <div>
          <h2>Simulation d’entretien IA</h2>
          <p className="muted">Cinq questions sur une offre et des conseils après chaque réponse.</p>
        </div>
        <Link className="sr-ghost" to="/candidate/simulation">
          <Sparkles size={18} /> M’entraîner
        </Link>
      </section>
      <ProfileSharing />
      <Feedback
        error={apps.error || interviews.error || rec.error || cvs.error}
        loading={apps.loading || interviews.loading}
      />
      <div className="sr-kpis">
        {[
          {
            label: "Candidatures envoyées",
            value: apps.data?.length ?? 0,
            icon: Send,
          },
          {
            label: "Candidatures actives",
            value: (apps.data ?? []).filter(
              (a) => !["REJECTED", "HIRED", "ARCHIVED"].includes(a.status),
            ).length,
            icon: BriefcaseBusiness,
          },
          {
            label: "Entretiens à venir",
            value: upcoming.length,
            icon: CalendarDays,
          },
          {
            label: "CV enregistrés",
            value: cvs.data?.length ?? 0,
            icon: FileText,
          },
        ].map((v) => (
          <div className="sr-card" key={v.label}>
            <v.icon size={22} />
            <p className="muted">{v.label}</p>
            <strong className="metric">{v.value}</strong>
          </div>
        ))}
      </div>
      <div className="product-grid">
        <section className="sr-card product-panel">
          <h3>Offres correspondant aux mentions de votre CV</h3>
          <p className="sr-note">
            Couverture textuelle des compétences requises. Le score aide à
            explorer les offres et ne détermine pas votre aptitude.
          </p>
          {(rec.data ?? []).slice(0, 4).map((r) => (
            <Link
              className="list-row"
              key={r.offerId}
              to={"/candidate/offers?offer=" + r.offerId}
            >
              <div>
                <strong>{r.title}</strong>
                <small>
                  {r.score === null
                    ? "Compétences non définies"
                    : r.score + " % de mentions retrouvées"}
                </small>
              </div>
              <ArrowUpRight size={18} />
            </Link>
          ))}
          {rec.data?.length === 0 && (
            <p className="muted">
              Importez un CV et consultez les offres publiées pour obtenir des
              rapprochements explicables.
            </p>
          )}
        </section>
        <section className="sr-card product-panel">
          <h3>Vos prochains entretiens</h3>
          {upcoming.slice(0, 4).map((i) => (
            <Link className="list-row" key={i.id} to="/candidate/interviews">
              <div>
                <strong>
                  {(apps.data ?? []).find((a) => a.offerId === i.offerId)
                    ?.offer ?? "Entretien"}
                </strong>
                <small>{new Date(i.startsAt).toLocaleString("fr-FR")}</small>
              </div>
              <span className="badge">
                {interviewLabel(i.status)}
              </span>
            </Link>
          ))}
          {!upcoming.length && (
            <p className="muted">
              Aucun entretien à venir. Vos invitations apparaîtront ici.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
export function CandidateOffers() {
  const { search } = useOutletContext<LayoutContext>();
  const offers = useRemote<Offer[]>("/api/candidate/offers", true);
  const fav = useRemote<number[]>("/api/candidate/favorites");
  const apps = useRemote<Application[]>("/api/candidate/applications", true);
  const [location, setLocation] = useState("");
  const [contract, setContract] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selection, setSelection] = useState<Offer | number | null>(
    () => Number(new URLSearchParams(window.location.search).get("offer")) || null,
  );
  const selected = typeof selection === "number"
    ? offers.data?.find((o) => o.id === selection) ?? null
    : selection;
  const setSelected = (offer: Offer | null) => setSelection(offer);
  const [letter, setLetter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<
    (Recommendation & { aiAdvice?: string }) | null
  >(null);
  const filtered = useMemo(
    () =>
      (offers.data ?? []).filter(
        (o) =>
          (!search ||
            normalize(
              [o.title, o.description, o.requiredSkills, o.location].join(" "),
            ).includes(normalize(search))) &&
          (!location || o.location === location) &&
          (!contract || o.contractType === contract) &&
          (!favoritesOnly || fav.data?.includes(o.id)),
      ),
    [offers.data, search, location, contract, favoritesOnly, fav.data],
  );
  async function favorite(o: Offer) {
    try {
      if (fav.data?.includes(o.id))
        await api.del("/api/candidate/favorites/" + o.id);
      else await api.post("/api/candidate/favorites/" + o.id, {});
      await fav.load();
    } catch (e) {
      toast(message(e), "error");
    }
  }
  async function apply() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/api/candidate/offers/" + selected.id + "/apply", {
        coverLetter: letter,
      });
      await apps.load();
      toast("Votre candidature a été transmise au recruteur.");
      setLetter("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function match() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      setResult(
        await api.post("/api/candidate/offers/" + selected.id + "/match", {}),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <Feedback
        error={offers.error || fav.error || apps.error}
        loading={offers.loading}
      />
      <div className="filter-bar">
        <label>
          Localisation
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          >
            <option value="">Toutes les villes</option>
            {[
              ...new Set(
                (offers.data ?? []).map((o) => o.location).filter(Boolean),
              ),
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Contrat
          <select
            value={contract}
            onChange={(e) => setContract(e.target.value)}
          >
            <option value="">Tous les contrats</option>
            {[
              ...new Set(
                (offers.data ?? []).map((o) => o.contractType).filter(Boolean),
              ),
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(e) => setFavoritesOnly(e.target.checked)}
          />
          Mes favoris
        </label>
      </div>
      <p className="muted">{filtered.length} offre(s) publiée(s)</p>
      <div className="product-grid">
        {filtered.map((o) => (
          <article className="sr-card job-card" key={o.id}>
            <div className="product-heading">
              <span className="job-symbol">
                <BriefcaseBusiness size={25} />
              </span>
              <button
                className="sr-icon-btn"
                onClick={() => favorite(o)}
                aria-label={
                  fav.data?.includes(o.id)
                    ? "Retirer des favoris"
                    : "Ajouter aux favoris"
                }
              >
                <Heart
                  size={21}
                  fill={fav.data?.includes(o.id) ? "currentColor" : "none"}
                />
              </button>
            </div>
            <h3>{o.title}</h3>
            <p className="muted">
              {[o.location, o.contractType, o.workMode]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="job-description">{o.description}</p>
            <div className="skill-chips">
              {(o.requiredSkills ?? "")
                .split(",")
                .filter(Boolean)
                .slice(0, 6)
                .map((s) => (
                  <span className="badge" key={s}>
                    {s.trim()}
                  </span>
                ))}
            </div>
            <button
              className="sr-primary"
              onClick={() => {
                setSelected(o);
                setResult(null);
                setError("");
                setLetter("");
              }}
            >
              {apps.data?.some((a) => a.offerId === o.id)
                ? "Voir ma candidature"
                : "Voir l’offre"}
            </button>
          </article>
        ))}
      </div>
      {!offers.loading && !filtered.length && (
        <div className="sr-card sr-empty">
          <h3>Aucune offre à afficher</h3>
          <p>
            Les offres ouvertes des recruteurs apparaîtront ici. Vous pouvez
            ajuster vos filtres.
          </p>
        </div>
      )}
      <Modal
        open={!!selected}
        title={selected?.title ?? "Offre"}
        onClose={() => {
          setSelected(null);
          setResult(null);
          setError("");
        }}
        wide
      >
        {selected && (
          <div className="product-stack">
            <p className="muted">
              {[selected.location, selected.contractType, selected.workMode]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="pre-wrap">{selected.description}</p>
            <h4>Compétences recherchées</h4>
            <p>{selected.requiredSkills}</p>
            <Link className="sr-ghost" to={"/candidate/simulation?offer=" + selected.id}>
              <Sparkles size={16} /> Simuler un entretien pour ce poste
            </Link>
            {apps.data?.some((a) => a.offerId === selected.id) ? (
              <div className="product-success">
                Vous avez postulé à cette offre.{" "}
                <Link to="/candidate/applications">Suivre ma candidature</Link>
              </div>
            ) : (
              <>
                <label>
                  Message au recruteur (facultatif)
                  <textarea
                    maxLength={10000}
                    rows={4}
                    value={letter}
                    onChange={(e) => setLetter(e.target.value)}
                  />
                </label>
                <p className="sr-note">
                  Importez un CV avant de postuler. Le recruteur recevra votre
                  profil et votre dernier CV. Les nouveaux CV seront ensuite
                  synchronisés avec son dossier.
                </p>
                <button className="sr-primary" disabled={busy} onClick={apply}>
                  <Send size={17} />
                  Envoyer ma candidature
                </button>
              </>
            )}
            <button className="sr-ghost" disabled={busy} onClick={match}>
              <Sparkles size={17} />
              Analyser mon CV pour cette offre
            </button>
            {error && (
              <div className="product-error" role="alert">
                {error}
              </div>
            )}
            {result && (
              <div className="analysis-result">
                <strong>{result.score}/100 — couverture textuelle</strong>
                <p>{result.summary}</p>
                <h4>Mentions retrouvées</h4>
                <ul>
                  {result.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <h4>Points à vérifier</h4>
                <ul>
                  {result.gaps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                {result.aiAdvice && (
                  <ReactMarkdown>{result.aiAdvice}</ReactMarkdown>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
export function CandidateApplications() {
  const remote = useRemote<Application[]>("/api/candidate/applications", true);
  return (
    <section className="sr-card product-panel">
      <h2>Mes candidatures</h2>
      <p className="muted">
        Statuts actualisés depuis le backend toutes les 20 secondes lorsque la
        page est visible.
      </p>
      <Feedback error={remote.error} loading={remote.loading} />
      <div className="table-scroll">
        <table className="application-table">
          <thead>
            <tr>
              <th>Offre</th>
              <th>Date d’envoi</th>
              <th>Statut actuel</th>
            </tr>
          </thead>
          <tbody>
            {(remote.data ?? []).map((a) => (
              <tr key={a.id}>
                <td data-label="Offre">{a.offer}</td>
                <td data-label="Date d’envoi">
                  {new Date(a.createdAt).toLocaleDateString("fr-FR")}
                </td>
                <td data-label="Statut actuel">
                  <span className={"badge " + a.status}>
                    {statusLabel(a.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remote.data?.length === 0 && (
        <div className="sr-empty">
          <h3>Votre parcours commence ici</h3>
          <p>Choisissez une offre pour envoyer votre première candidature.</p>
          <Link className="sr-primary" to="/candidate/offers">
            Explorer les offres
          </Link>
        </div>
      )}
      <button className="text-button" onClick={remote.load}>
        Actualiser les statuts
      </button>
    </section>
  );
}
export function CandidateResumes() {
  const remote = useRemote<Resume[]>("/api/candidate/resumes");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [reviewError, setReviewError] = useState("");
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const validation = validateResumeFile(f);
    if (validation) {
      setError(validation);
      e.target.value = "";
      return;
    }
    setBusy(true);
    setError("");
    try {
      setReviewError("");
      await api.upload("/api/candidate/resumes", f);
      await remote.load();
      setAnalysis("");
      toast("CV enregistré et texte extrait.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function analyze() {
    setAnalyzing(true);
    setReviewError("");
    setAnalysis("");
    try {
      setAnalysis((await api.post("/api/candidate/cv-analysis", {})).reply);
    } catch (e) {
      setReviewError(message(e));
    } finally {
      setAnalyzing(false);
    }
  }
  return (
    <div className="product-stack">
      <section className="sr-card product-panel">
        <span className="section-tag">VOTRE PARCOURS, VOTRE HISTOIRE</span>
        <h2>Mes CV</h2>
        <p className="muted">
          Ajoutez une nouvelle version pour mettre à jour votre CV. Le dernier
          fichier sera utilisé pour vos nouvelles candidatures.
        </p>
        <label className="upload-area">
          <Upload size={28} />
          <strong>Importer un PDF ou DOCX</strong>
          <span>Document contenant du texte · {resumeLimitMb} Mo maximum</span>
          <input
            type="file"
            accept=".pdf,.docx"
            disabled={busy || analyzing}
            onChange={upload}
          />
        </label>
        <Feedback error={error || remote.error} loading={remote.loading} />
        {!!remote.data?.length && (
          <Link className="cv-fill" to="/candidate/profile">
            <span><strong>Compléter mon profil avec ce CV</strong><br />
              Vérifiez les champs préremplis avant de les enregistrer.</span>
            <ArrowUpRight aria-hidden size={20} />
          </Link>
        )}
        {(remote.data ?? [])
          .slice()
          .reverse()
          .map((r, i) => (
            <div className="list-row" key={r.id}>
              <FileText size={23} />
              <div className="flex-one">
                <strong>
                  {r.fileName}{" "}
                  {i === 0 && <span className="badge">Version actuelle</span>}
                </strong>
                <small>{r.textLength} caractères extraits</small>
                <p className="resume-preview">{r.preview}</p>
              </div>
              <button
                className="sr-ghost"
                onClick={() =>
                  api
                    .download(r.id, r.fileName)
                    .catch((e) => setError(message(e)))
                }
              >
                <Download size={17} />
                Télécharger
              </button>
            </div>
          ))}
        {remote.data?.length === 0 && (
          <p className="muted">Aucun CV enregistré.</p>
        )}
      </section>
      <section className="sr-card product-panel">
        <h3>Un regard sur votre CV</h3>
        <p className="muted">
          L’IA propose des pistes d’amélioration à partir du texte de votre
          dernier CV. Vérifiez chaque suggestion avant de modifier votre
          document.
        </p>
        <button
          className="sr-primary"
          disabled={busy || analyzing || !remote.data?.length}
          onClick={analyze}
        >
          <Sparkles size={18} />
          {analyzing ? "Analyse en cours…" : "Analyser mon CV"}
        </button>
        {reviewError && <div role="alert" className="product-error">{reviewError}</div>}
        {analysis && (
          <div className="analysis-result" aria-live="polite">
            <ReactMarkdown>{analysis}</ReactMarkdown>
          </div>
        )}
      </section>
    </div>
  );
}
export function CandidateInterviews() {
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selected, setSelected] = useState<number>();
  const remote = useRemote<Interview[]>("/api/candidate/interviews", true);
  const apps = useRemote<Application[]>("/api/candidate/applications");
  const [reply, setReply] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  async function respond(i: Interview, status: string) {
    setBusy(i.id);
    setError("");
    try {
      await api.post("/api/candidate/interviews/" + i.id + "/respond", {
        status,
        message: status === "RESCHEDULE_REQUESTED" ? reply[i.id]?.trim() : "",
      });
      setReply((v) => ({ ...v, [i.id]: "" }));
      await remote.load();
      toast("Réponse enregistrée et recruteur notifié.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="sr-card product-panel">
      <h2>Mes entretiens</h2>
      <p className="muted">
        Les horaires sont affichés dans le fuseau horaire local du projet.
      </p>
      <Feedback
        error={error || remote.error || apps.error}
        loading={remote.loading}
      />
      <InterviewCalendar focus={calendarDate} setFocus={setCalendarDate} selected={selected}
        events={(remote.data ?? []).map(i => ({
          ...i, title: apps.data?.find(a => a.offerId === i.offerId)?.offer ?? "Entretien"
        }))}
        onOpen={id => {
          setSelected(id);
          const el = document.getElementById("meeting-" + id);
          el?.focus({ preventScroll: true });
          el?.scrollIntoView({ block: "center" });
        }} />
      {(remote.data ?? []).map((i) => (
        <article className="interview-item" key={i.id} id={"meeting-" + i.id} tabIndex={-1} data-current={selected === i.id}>
          <div className="product-heading">
            <div>
              <h3>
                {apps.data?.find((a) => a.offerId === i.offerId)?.offer ??
                  "Entretien"}
              </h3>
              <p>{new Date(i.startsAt).toLocaleString("fr-FR")}</p>
            </div>
            <span className="badge">{interviewLabel(i.status)}</span>
          </div>
          {i.candidateReply && <p>Votre réponse : {i.candidateReply}</p>}
          {i.status !== "CANCELLED" && new Date(i.startsAt) > new Date() && (
            <>
              <div className="sr-actions">
                <button
                  className="sr-primary"
                  disabled={busy === i.id || i.status === "CONFIRMED"}
                  onClick={() => respond(i, "CONFIRMED")}
                >
                  Confirmer ma disponibilité
                </button>
                <button
                  className="sr-ghost"
                  onClick={() =>
                    downloadInterview(i, "Entretien SmartRecruit AI")
                  }
                >
                  Ajouter au calendrier
                </button>
              </div>
              <label>
                Proposer d’autres disponibilités
                <textarea
                  value={reply[i.id] ?? ""}
                  maxLength={2000}
                  onChange={(e) =>
                    setReply((v) => ({ ...v, [i.id]: e.target.value }))
                  }
                  placeholder="Indiquez des créneaux alternatifs…"
                />
              </label>
              <button
                className="text-button"
                disabled={busy === i.id || !reply[i.id]?.trim()}
                onClick={() => respond(i, "RESCHEDULE_REQUESTED")}
              >
                Demander un autre créneau
              </button>
            </>
          )}
        </article>
      ))}
      {remote.data?.length === 0 && (
        <p className="muted">Aucun entretien proposé pour le moment.</p>
      )}
    </section>
  );
}
export function CandidateAssistant() {
  const { messages, input: text, setInput: setText, busy, send, error } = useConversation("career");
  return (
    <section className="sr-card product-panel">
      <h2>Préparer la suite avec l’IA</h2>
      <p className="muted">
        Un assistant basé sur votre dernier CV, pour clarifier votre parcours et
        préparer vos entretiens.
      </p>
      <div className="sr-actions">
        <button
          className="sr-ghost"
          disabled={busy}
          onClick={() =>
            send(
              "Propose cinq questions d’entretien adaptées aux faits de mon CV, avec des pistes pour structurer mes réponses sans inventer de faits.",
            )
          }
        >
          Préparer un entretien
        </button>
        <button
          className="sr-ghost"
          disabled={busy}
          onClick={() =>
            send(
              "Quelles améliorations puis-je apporter à la présentation de mon CV ? Cite des passages précis.",
            )
          }
        >
          Améliorer mon CV
        </button>
      </div>
      <div className="chat-history">
        {messages.map((m, i) => (
          <article className={"chat-message " + m.role} key={i}>
            <small>{m.role === "user" ? "Vous" : "Assistant IA"}</small>
            <ReactMarkdown skipHtml disallowedElements={["img"]}>{m.content}</ReactMarkdown>
          </article>
        ))}
        {!messages.length && (
          <p className="muted">
            Importez un CV, puis posez votre première question.
          </p>
        )}
        {busy && <p role="status">L’assistant analyse le contexte…</p>}
      </div>
      {error && (
        <div className="product-error" role="alert">
          {error}
        </div>
      )}
      <form
        className="chat-compose"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          required
          maxLength={4000}
          disabled={busy}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Votre question"
          placeholder="Posez une question sur votre parcours…"
        />
        <button className="sr-primary" disabled={busy}>
          <Send size={18} />
          Envoyer
        </button>
      </form>
      <p className="sr-note">
        Réponses consultatives. Les informations du CV ne garantissent pas
        l’exactitude de toutes les suggestions.
      </p>
    </section>
  );
}
