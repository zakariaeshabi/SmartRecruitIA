import ReactMarkdown from "react-markdown";
import { useConversation } from "../hooks/useConversation";
import BrandMark from "./BrandMark";
import { Send, X } from "lucide-react";
import { useEffect, useRef } from "react";

export default function AssistantPanel({
  candidate,
  open,
  onClose,
}: {
  candidate: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const { messages, input, setInput, busy: loading, send, error: chatError } = useConversation("general");
  const panel = useRef<HTMLElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const suggestions = candidate
    ? ["Comment préparer un entretien ?", "Comment structurer mon CV ?", "Comment répondre à une offre ?"]
    : ["Comment rédiger une offre ?", "Comment préparer un entretien ?", "Quels éléments vérifier sur un CV ?"];

  useEffect(() => {
    if (!open || loading) return;
    // Do not summon the keyboard when a touch user opens the panel or receives a reply.
    if (matchMedia("(hover: hover) and (pointer: fine)").matches)
      field.current?.focus({ preventScroll: true });
  }, [open, loading]);

  useEffect(() => {
    const log = history.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, loading, open, chatError]);

  useEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    const node = panel.current;
    const fit = () => {
      if (!viewport || !node || viewport.scale !== 1) return;
      node.style.setProperty("--visible-height", viewport.height + "px");
      node.style.setProperty("--visible-top", viewport.offsetTop + "px");
    };
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <aside ref={panel} className="sr-drawer" role="dialog" aria-label="Assistant IA">
      <div className="sr-drawer-head">
        <h2>
          <BrandMark assistant size={34} /> <span>Assistant IA</span>
        </h2>
        <button
          className="sr-icon-btn"
          aria-label="Fermer l'assistant"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div ref={history} className="sr-chat-body" role="log" aria-label="Discussion générale">
        {messages.length === 0 && (
          <>
            <div className="sr-bubble bot">
              <p>Bonjour ! Que souhaitez-vous savoir ?</p>
              <p>Cette discussion n’utilise aucun dossier. {candidate
                ? "Pour une question sur votre CV, ouvrez « Assistant carrière »."
                : "Pour examiner une candidature, ouvrez « Agent IA »."}</p>
            </div>
            <div className="sr-chips">
              {suggestions.map((s) => (
                <button key={s} className="sr-chip" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={"sr-bubble " + (m.role === "user" ? "user" : "bot")}
          >
            {m.role === "user" ? m.content : <ReactMarkdown skipHtml disallowedElements={["img"]}>{m.content}</ReactMarkdown>}
          </div>
        ))}
        {loading && (
          <div role="status" className="sr-bubble bot">Je prépare votre réponse…</div>
        )}
        {chatError && <div className="product-error" role="alert">{chatError}</div>}
      </div>
      <form
        className="sr-chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          ref={field}
          maxLength={4000}
          disabled={loading}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Posez une question..."
          aria-label="Votre question"
        />
        <button
          type="submit"
          className="sr-primary"
          aria-label="Envoyer"
          disabled={loading || !input.trim()}
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
}
