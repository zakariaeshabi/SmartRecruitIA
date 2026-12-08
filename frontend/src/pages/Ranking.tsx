import { Fragment, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Candidate, JobOffer } from "../types";

interface Rec {
  id: number;
  offerId: number;
  candidateId: number;
  score: number;
  resultJson: string;
}

const color = (s: number) =>
  s >= 70 ? "#16a34a" : s >= 40 ? "#f59e0b" : "#dc2626";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Ranking() {
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [offerId, setOfferId] = useState<number | "">("");
  const [records, setRecords] = useState<Rec[]>([]);
  const [progress, setProgress] = useState("");
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    api
      .get("/api/candidates")
      .then(setCandidates)
      .catch((e: Error) => setProgress(e.message));
    api
      .get("/api/offers")
      .then((o: JobOffer[]) => {
        setOffers(o);
        if (o.length) {
          const wanted = Number(
            new URLSearchParams(window.location.search).get("offer"),
          );
          setOfferId(o.some((x) => x.id === wanted) ? wanted : o[0].id);
        }
      })
      .catch((e: Error) => setProgress(e.message));
  }, []);

  const loadRanking = (id: number) =>
    api
      .get(`/api/match/offer/${id}`)
      .then(setRecords)
      .catch((e: Error) => setProgress(e.message));
  useEffect(() => {
    if (offerId !== "") loadRanking(offerId);
  }, [offerId]);

  async function analyzeAll() {
    if (offerId === "") return;
    setRunning(true);
    let done = 0,
      failed = 0;
    const failures: string[] = [];
    for (const c of candidates) {
      setProgress(
        `Analyse de ${c.fullName} (${done + failed + 1}/${candidates.length})...`,
      );
      try {
        await api.post(`/api/match/${offerId}/${c.id}`, {});
        done++;
      } catch (error) {
        failed++;
        failures.push(
          c.fullName +
            ": " +
            (error instanceof Error ? error.message : "Erreur inconnue"),
        );
      }
      await sleep(1500);
    }
    setProgress(
      `Terminé : ${done} analysé(s), ${failed} échec(s). ${failures.join(" ; ")}`,
    );
    setRunning(false);
    loadRanking(offerId);
  }

  const name = (id: number) =>
    candidates.find((c) => c.id === id)?.fullName ?? `#${id}`;
  const parse = (r: Rec) => {
    try {
      return JSON.parse(r.resultJson);
    } catch {
      return null;
    }
  };

  return (
    <div>
      <h1>Classement des candidats</h1>
      <div
        className="card"
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <select
          value={offerId}
          onChange={(e) => setOfferId(Number(e.target.value))}
          style={{ flex: 1 }}
        >
          {offers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
        <button
          onClick={analyzeAll}
          disabled={running || offerId === "" || candidates.length === 0}
        >
          {running ? "Analyse en cours..." : "Analyser tous les candidats"}
        </button>
      </div>
      {progress && <p>{progress}</p>}

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Candidat</th>
            <th>Score</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {records.map((r, i) => {
            const d = parse(r);
            return (
              <Fragment key={r.id}>
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>{name(r.candidateId)}</td>
                  <td style={{ width: 280 }}>
                    <strong style={{ color: color(r.score) }}>
                      {r.score}/100
                    </strong>
                    <div
                      style={{
                        background: "#e2e8f0",
                        borderRadius: 6,
                        height: 8,
                        marginTop: 4,
                      }}
                    >
                      <div
                        style={{
                          width: `${r.score}%`,
                          background: color(r.score),
                          height: 8,
                          borderRadius: 6,
                        }}
                      />
                    </div>
                  </td>
                  <td>
                    <button
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                    >
                      Détails
                    </button>
                  </td>
                </tr>
                {open === r.id && d && (
                  <tr key={`d${r.id}`}>
                    <td colSpan={4} style={{ background: "#f8fafc" }}>
                      <p>{d.summary}</p>
                      {d.aiAdvice && <p className="pre-wrap">{d.aiAdvice}</p>}
                      <strong>Points forts</strong>
                      <ul>
                        {d.strengths?.map((s: string, k: number) => (
                          <li key={k}>{s}</li>
                        ))}
                      </ul>
                      <strong>Manques</strong>
                      <ul>
                        {d.gaps?.map((g: string, k: number) => (
                          <li key={k}>{g}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {records.length === 0 && (
            <tr>
              <td colSpan={4}>Aucune analyse pour cette offre</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
