import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { api } from "../api/client";
import { useRemote } from "../hooks/useRemote";
import { Feedback } from "./CandidateSpace";
import type { Candidate, JobOffer } from "../types";
interface Message {
  role: "user" | "assistant";
  content: string;
}
export default function Agent() {
  const offers = useRemote<JobOffer[]>("/api/offers");
  const candidates = useRemote<Candidate[]>("/api/candidates");
  const [offerId, setOffer] = useState("");
  const [candidateId, setCandidate] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(text: string) {
    if (!text.trim() || busy || !offerId || !candidateId) return;
    const next: Message[] = [
      ...messages,
      { role: "user" as const, content: text },
    ].slice(-19);
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    try {
      const r = await api.post("/api/agent/chat", {
        offerId: Number(offerId),
        candidateId: Number(candidateId),
        messages: next,
      });
      setMessages([...next, { role: "assistant", content: r.reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assistant indisponible");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="sr-card product-panel">
      <span className="section-tag">DES FAITS POUR ÉCLAIRER VOS ÉCHANGES</span>
      <h2>Agent recruteur IA</h2>
      <p className="muted">
        Interrogez le CV d’un candidat dans le contexte d’une offre. Les
        réponses restent consultatives et les preuves doivent être vérifiées.
      </p>
      <Feedback
        error={offers.error || candidates.error || error}
        loading={offers.loading || candidates.loading}
      />
      <div className="filter-bar">
        <label>
          Offre
          <select
            required
            value={offerId}
            onChange={(e) => {setOffer(e.target.value);setMessages([]);setError("");}}
          >
            <option value="">Choisir une offre</option>
            {(offers.data ?? []).map((o) => (
              <option value={o.id} key={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Candidat
          <select
            required
            value={candidateId}
            onChange={(e) => {setCandidate(e.target.value);setMessages([]);setError("");}}
          >
            <option value="">Choisir un candidat</option>
            {(candidates.data ?? []).map((c) => (
              <option value={c.id} key={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="sr-actions">
        {[
          "Résume l’adéquation de ce candidat avec l’offre en citant les preuves du CV.",
          "Quelles compétences demandées ne sont pas mentionnées dans le CV ?",
          "Propose cinq questions d’entretien ciblées sur les points incertains.",
        ].map((q, i) => (
          <button
            className="sr-ghost"
            key={q}
            disabled={busy || !offerId || !candidateId}
            onClick={() => send(q)}
          >
            <Sparkles size={16} />
            {
              [
                "Adéquation avec l’offre",
                "Points à vérifier",
                "Préparer l’entretien",
              ][i]
            }
          </button>
        ))}
      </div>
      <div className="chat-history">
        {messages.map((m, i) => (
          <article className={"chat-message " + m.role} key={i}>
            <small>{m.role === "user" ? "Vous" : "Assistant IA"}</small>
            <ReactMarkdown>{m.content}</ReactMarkdown>
          </article>
        ))}
        {!messages.length && (
          <p className="muted">
            Choisissez une offre et un candidat ayant un CV importé.
          </p>
        )}
        {busy && <p role="status">Analyse du contexte en cours…</p>}
      </div>
      <form
        className="chat-compose"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          maxLength={4000}
          required
          onChange={(e) => setInput(e.target.value)}
          placeholder="Votre question sur ce CV…"
          aria-label="Votre question"
        />
        <button
          className="sr-primary"
          disabled={busy || !offerId || !candidateId}
        >
          <Send size={17} />
          Envoyer
        </button>
      </form>
    </section>
  );
}
