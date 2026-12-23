import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { api } from "../api/client";
import { toast } from "../toast";
import { useRemote } from "../hooks/useRemote";
import { Feedback } from "./CandidateSpace";
import { STATUS_ORDER, statusLabel } from "../candidatesTypes";
import type { Candidate, JobOffer } from "../types";
import type { LayoutContext } from "../layoutContext";
import ApplicationBoard from "../components/ApplicationBoard";
import { useApplications, type Application, type ApplicationFeed } from "../hooks/useApplications";
import { Columns3, List } from "lucide-react";
const sourceLabels: Record<string, string> = {
  PROFILE_SHARE: "Profil partagé",
  DIRECT: "Candidature directe",
  CV_IMPORT: "Importation de CV",
  MANUAL: "Ajout manuel",
  REFERRAL: "Recommandation",
  DECLARED_EXTERNAL: "Source externe déclarée",
  UNKNOWN: "Source inconnue",
};
export default function Applications() {
  const remote = useApplications();
  const candidates = useRemote<Candidate[]>("/api/candidates");
  return <ApplicationPanel remote={remote} candidates={candidates} />;
}

export function ApplicationPanel({ remote, candidates }: {
  remote: ApplicationFeed;
  candidates?: { data: Candidate[] | null; error: string };
}) {
  const [board, setBoard] = useState(!candidates);
  const { search } = useOutletContext<LayoutContext>();
  const offers = useRemote<JobOffer[]>("/api/offers");
  const [candidateId, setCandidate] = useState("");
  const [offerId, setOffer] = useState(
    () => new URLSearchParams(location.search).get("offer") ?? "",
  );
  const [offerFilter, setOfferFilter] = useState(offerId);
  const [source, setSource] = useState("MANUAL");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function status(a: Application, value: string) {
    setError("");
    setBusy(true);
    try {
      await api.put("/api/applications/" + a.id + "/status", { status: value });
      await remote.load();
      toast(
        "Statut enregistré. Le candidat peut le consulter dans son espace.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mise à jour impossible");
    } finally {
      setBusy(false);
    }
  }
  async function associate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/api/applications", {
        offerId: Number(offerId),
        candidateId: Number(candidateId),
        source,
      });
      await remote.load();
      setOfferFilter(offerId);
      setFilter("");
      toast("Candidature associée.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Association impossible");
    } finally {
      setBusy(false);
    }
  }
  const list = (remote.data ?? []).filter(
    (a) =>
      (!filter || a.status === filter) &&
      (!search ||
        [a.candidate, a.email, a.offer]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (!offerFilter || a.offerId === Number(offerFilter)),
  );
  return (
    <div className="product-stack">
      <Feedback
        error={error || remote.error || candidates?.error || offers.error}
        loading={remote.loading}
      />
      {candidates && <section className="sr-card product-panel">
        <h2>Associer un candidat à une offre</h2>
        <form className="filter-bar" onSubmit={associate}>
          <label>
            Candidat
            <select
              required
              value={candidateId}
              onChange={(e) => setCandidate(e.target.value)}
            >
              <option value="">Choisir un candidat</option>
              {(candidates.data ?? []).map((c) => (
                <option value={c.id} key={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Offre
            <select
              required
              value={offerId}
              onChange={(e) => setOffer(e.target.value)}
            >
              <option value="">Choisir une offre</option>
              {(offers.data ?? []).map((o) => (
                <option value={o.id} key={o.id}>
                  {o.title}
                  {o.status !== "OPEN" ? " (" + o.status + ")" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Source déclarée
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              {Object.entries(sourceLabels)
                .filter(([key]) => key !== "DIRECT")
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <button className="sr-primary" disabled={busy}>
            Associer
          </button>
        </form>
      </section>}
      <section className="sr-card product-panel flow-panel">
        <div className="flow-controls">
          <h2>Suivi des candidatures</h2>
          <div className="flow-switch" role="group" aria-label="Vue des candidatures">
            <button aria-pressed={!board} onClick={() => setBoard(false)}><List size={16} />Liste</button>
            <button aria-pressed={board} onClick={() => setBoard(true)}><Columns3 size={16} />Kanban</button>
          </div>
          <select aria-label="Filtrer par offre" value={offerFilter} onChange={e => setOfferFilter(e.target.value)}>
            <option value="">Toutes les offres</option>
            {offers.data?.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
          <select
            aria-label="Filtrer par statut"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Tous les statuts</option>
            {STATUS_ORDER.map((s) => (
              <option value={s} key={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        {board ? <ApplicationBoard list={list} busy={busy} move={status} /> : <>
        <p className="sr-note">
          Le statut appartient à chaque candidature. Une modification est
          visible dans l’espace du candidat après actualisation.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Candidat</th>
                <th>Offre</th>
                <th>Source</th>
                <th>Date</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.candidate}</strong>
                    <small className="block">{a.email}</small>
                    {a.coverLetter && (
                      <details>
                        <summary>Message</summary>
                        <p className="pre-wrap">{a.coverLetter}</p>
                      </details>
                    )}
                  </td>
                  <td>{a.offer}</td>
                  <td>{sourceLabels[a.source] ?? "Source inconnue"}</td>
                  <td>{new Date(a.createdAt).toLocaleDateString("fr-FR")}</td>
                  <td>
                    <select
                      disabled={busy}
                      aria-label={
                        "Statut de " + a.candidate + " pour " + a.offer
                      }
                      value={a.status}
                      onChange={(e) => status(a, e.target.value)}
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>}
        {!list.length && !remote.loading && (
          <p className="muted">Aucune candidature pour ces critères.</p>
        )}
        <button className="text-button" onClick={remote.load}>
          Actualiser
        </button>
      </section>
    </div>
  );
}
