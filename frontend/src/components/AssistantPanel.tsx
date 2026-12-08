import BrandMark from "./BrandMark";
import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { api } from "../api/client";
import type { Candidate, JobOffer } from "../types";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "Résume l'adéquation de ce candidat avec l'offre.",
  "Quelles compétences de l'offre ne sont pas dans le CV ?",
  "Propose 5 questions d'entretien ciblées.",
];

export default function AssistantPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [offerId, setOfferId] = useState<number | "">("");
  const [candidateId, setCandidateId] = useState<number | "">("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    api
      .get("/api/offers")
      .then((o: JobOffer[]) => {
        setOffers(o);
        if (o.length) setOfferId((prev) => (prev === "" ? o[0].id : prev));
      })
      .catch((e: Error) => setError(e.message));
    api
      .get("/api/candidates")
      .then((c: Candidate[]) => {
        setCandidates(c);
        if (c.length) setCandidateId((prev) => (prev === "" ? c[0].id : prev));
      })
      .catch((e: Error) => setError(e.message));
  }, [open]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function send(text: string) {
    if (!text.trim() || offerId === "" || candidateId === "" || loading) return;
    const next: Message[] = [
      ...messages,
      { role: "user" as const, content: text },
    ].slice(-19);
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const r = await api.post("/api/agent/chat", {
        offerId,
        candidateId,
        messages: next,
      });
      setMessages([
        ...next,
        { role: "assistant", content: String(r.reply).replace(/\*\*/g, "") },
      ]);
    } catch (err) {
      setMessages([
        ...next,
        {
          role: "assistant",
          content:
            "Erreur : " + (err instanceof Error ? err.message : "indisponible"),
        },
      ]);
    }
    setLoading(false);
  }

  useEffect(() => {
    setMessages([]);
    setError("");
  }, [offerId, candidateId]);

  if (!open) return null;
  return (
    <aside className="sr-drawer" role="dialog" aria-label="Assistant IA">
      {error && (
        <p className="product-error" role="alert">
          {error}
        </p>
      )}
      <div className="sr-drawer-head">
        <h2>
          <BrandMark assistant size={34} /> <span className="sr-sr-only">Assistant IA</span>
        </h2>
        <button
          className="sr-icon-btn"
          aria-label="Fermer l'assistant"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className="sr-chat-selects">
        <select
          aria-label="Offre"
          value={offerId}
          onChange={(e) => {
            setOfferId(Number(e.target.value));
            setMessages([]);
          }}
        >
          {offers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Candidat"
          value={candidateId}
          onChange={(e) => {
            setCandidateId(Number(e.target.value));
            setMessages([]);
          }}
        >
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.fullName}
            </option>
          ))}
        </select>
      </div>
      <div className="sr-chat-body">
        {messages.length === 0 && (
          <div className="sr-chips">
            {SUGGESTIONS.map((s) => (
              <button key={s} className="sr-chip" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={"sr-bubble " + (m.role === "user" ? "user" : "bot")}
          >
            {m.content}
          </div>
        ))}
        {loading && (
          <div className="sr-bubble bot">L'assistant analyse le CV...</div>
        )}
        <div ref={bottom} />
      </div>
      <form
        className="sr-chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Posez une question..."
          aria-label="Votre question"
        />
        <button
          type="submit"
          className="sr-primary"
          aria-label="Envoyer"
          disabled={loading}
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
}
