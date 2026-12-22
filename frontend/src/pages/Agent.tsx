import { useConversation } from "../hooks/useConversation";
import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useRemote } from "../hooks/useRemote";
import { Feedback } from "./CandidateSpace";
import type { Candidate, JobOffer } from "../types";
export default function Agent() {
  const offers = useRemote<JobOffer[]>("/api/offers");
  const candidates = useRemote<Candidate[]>("/api/candidates");
  const [offerId, setOffer] = useState("");
  const [candidateId, setCandidate] = useState("");
  const { messages, input, setInput, busy, send, error, reset } = useConversation({ offerId: Number(offerId), candidateId: Number(candidateId) });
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
          <select disabled={busy}
            required
            value={offerId}
            onChange={(e) => {setOffer(e.target.value);reset();}}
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
          <select disabled={busy}
            required
            value={candidateId}
            onChange={(e) => {setCandidate(e.target.value);reset();}}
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
            <ReactMarkdown skipHtml disallowedElements={["img"]}>{m.content}</ReactMarkdown>
          </article>
        ))}
        {!messages.length && (
          <p className="muted">
            {offerId && candidateId
              ? "Posez une question sur ce CV ou choisissez une suggestion."
              : "Choisissez une offre et un candidat ayant un CV importé."}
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
          disabled={busy || !offerId || !candidateId}
          value={input}
          maxLength={4000}
          required
          onChange={(e) => setInput(e.target.value)}
          placeholder="Votre question sur ce CV…"
          aria-label="Votre question"
        />
        <button
          className="sr-primary"
          disabled={busy || !offerId || !candidateId || !input.trim()}
        >
          <Send size={17} />
          Envoyer
        </button>
      </form>
    </section>
  );
}
