import InterviewCalendar from "../components/InterviewCalendar";
import { useState } from "react";
import { api } from "../api/client";
import { toast } from "../toast";
import { useRemote } from "../hooks/useRemote";
import { interviewLabel, downloadInterview } from "../utils/interviews";
import { Feedback } from "./CandidateSpace";
import { useApplications, type ApplicationFeed } from "../hooks/useApplications";
interface Interview {
  id: number;
  candidateId: number;
  offerId: number;
  startsAt: string;
  status: string;
  candidateReply: string;
}
export default function Interviews() {
  const apps = useApplications();
  return <InterviewPanel apps={apps} />;
}

export function InterviewPanel({ apps, embedded = false }: { apps: ApplicationFeed; embedded?: boolean }) {
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selected, setSelected] = useState<number>();
  const [planning, setPlanning] = useState(!embedded);
  function reveal(target: string) {
    requestAnimationFrame(() => {
      const el = document.getElementById(target);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center" });
    });
  }
  const remote = useRemote<Interview[]>("/api/interviews", true);
  const [id, setId] = useState("");
  const [when, setWhen] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [dates, setDates] = useState<Record<number, string>>({});
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await Promise.all([remote.load(), apps.load()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible");
      reveal("meeting-error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="product-stack">
      {error && <div id="meeting-error" tabIndex={-1} role="alert" className="product-error">{error}</div>}
      <Feedback
        error={remote.error || apps.error}
        loading={remote.loading}
      />
      <section className="sr-card product-panel">
        <div className="flow-controls">
          <h2>Calendrier des entretiens</h2>
          <button className="sr-ghost" onClick={() => {setPlanning(true); reveal("planner");}}>Planifier un entretien</button>
        </div>
        <InterviewCalendar
          focus={calendarDate} setFocus={setCalendarDate}
          selected={selected}
          events={(remote.data ?? []).map(i => {
            const a = apps.data?.find(a => a.offerId === i.offerId && a.candidateId === i.candidateId);
            return { ...i, title: a?.candidate ?? "Entretien", detail: a?.offer };
          })}
          onSlot={at => {
            setPlanning(true);
            setWhen(at);
            reveal("planner");
          }}
          onOpen={key => {
            setSelected(key);
            reveal("meeting-" + key);
          }}
        />
      </section>
      {planning && <section className="sr-card product-panel" id="planner" tabIndex={-1}>
        <h2>Planifier un entretien</h2>
        <p className="muted">
          Associez d’abord le candidat à une offre dans Candidatures. Le
          candidat inscrit sera notifié dans son espace.
        </p>
        <form
          className="sr-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const a = apps.data?.find((a) => a.id === Number(id));
              if (!a) throw new Error("Choisissez une candidature.");
              const created = await api.post("/api/interviews", {
                candidateId: a.candidateId,
                offerId: a.offerId,
                startsAt: when,
                notes,
              });
              setSelected(created.id);
              setCalendarDate(new Date(created.startsAt));
              setWhen("");
              setNotes("");
              toast("Entretien proposé et notification enregistrée.");
            });
          }}
        >
          <label>
            Candidature
            <select required value={id} onChange={(e) => setId(e.target.value)}>
              <option value="">Choisir…</option>
              {(apps.data ?? [])
                .filter((a) => !["REJECTED", "ARCHIVED"].includes(a.status))
                .map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.candidate} — {a.offer}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Date et heure locale
            <input
              required
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
          <label>
            Notes internes
            <textarea
              value={notes}
              maxLength={10000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <button className="sr-primary" disabled={busy}>
            Proposer cet entretien
          </button>
        </form>
      </section>}
      {(!embedded || selected != null) && <section className="sr-card product-panel">
        <h2>{embedded ? "Détail de l’entretien" : "Liste des entretiens"}</h2>
        {(remote.data ?? []).filter(i => !embedded || i.id === selected).map((i) => {
          const a = apps.data?.find(
            (a) => a.offerId === i.offerId && a.candidateId === i.candidateId,
          );
          return (
            <article className="interview-item" id={"meeting-" + i.id} tabIndex={-1} data-current={selected === i.id} key={i.id}>
              <div className="product-heading">
                <div>
                  <h3>
                    {a?.candidate ?? "Candidat"} — {a?.offer ?? "Offre"}
                  </h3>
                  <p>{new Date(i.startsAt).toLocaleString("fr-FR")}</p>
                </div>
                <span className="badge">{interviewLabel(i.status)}</span>
              </div>
              {i.candidateReply && (
                <p>Réponse du candidat : {i.candidateReply}</p>
              )}
              {i.status !== "CANCELLED" && (
                <div className="sr-actions">
                  <button
                    className="sr-ghost"
                    onClick={() =>
                      downloadInterview(
                        i,
                        "Entretien — " + (a?.candidate ?? "Candidat"),
                      )
                    }
                  >
                    Exporter au calendrier
                  </button>
                  <button
                    className="sr-ghost"
                    disabled={busy}
                    onClick={() => setEditing(editing === i.id ? null : i.id)}
                  >
                    Modifier le créneau
                  </button>
                  <button
                    className="sr-ghost"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Annuler cet entretien et notifier le candidat ?",
                        )
                      )
                        run(async () => {
                          await api.del("/api/interviews/" + i.id);
                          setEditing((current) => current === i.id ? null : current);
                          toast("Entretien annulé.");
                        });
                    }}
                  >
                    Annuler
                  </button>
                </div>
              )}
              {i.status !== "CANCELLED" && editing === i.id && (
                <form
                  className="filter-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      await api.put("/api/interviews/" + i.id, {
                        startsAt: dates[i.id],
                      });
                      setCalendarDate(new Date(dates[i.id]));
                      setSelected(i.id);
                      setEditing(null);
                      toast("Nouveau créneau proposé au candidat.");
                    });
                  }}
                >
                  <input
                    type="datetime-local"
                    required
                    value={dates[i.id] ?? ""}
                    aria-label="Nouveau créneau"
                    onChange={(e) =>
                      setDates((v) => ({ ...v, [i.id]: e.target.value }))
                    }
                  />
                  <button className="sr-primary" disabled={busy}>
                    Proposer le nouveau créneau
                  </button>
                </form>
              )}
            </article>
          );
        })}
        {remote.data?.length === 0 && (
          <p className="muted">Aucun entretien planifié.</p>
        )}
      </section>}
    </div>
  );
}
