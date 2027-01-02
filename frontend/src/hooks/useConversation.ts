import { useRef, useState } from "react";
import { api } from "../api/client";

type Message = { role: "user" | "assistant"; content: string };
type Selection = { offerId: number | ""; candidateId: number | "" };

export function useConversation(mode: Selection | "general" | "career") {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const sending = useRef(false);
  const selection = typeof mode === "object" ? mode : undefined;
  const endpoint = mode === "general" ? "/api/me/assistant/chat"
    : mode === "career" ? "/api/candidate/chat" : "/api/agent/chat";
  const ready = !selection || Boolean(selection.offerId && selection.candidateId);

  function reset() {
    generation.current++;
    sending.current = false;
    setBusy(false);
    setMessages([]);
    setError("");
    setInput("");
  }

  async function send(text: string) {
    if (sending.current || !ready || !text.trim()) return;
    const current = ++generation.current;
    sending.current = true;
    setBusy(true);
    setError("");
    setInput("");
    const next: Message[] = [...messages, { role: "user", content: text.trim() } as const];
    setMessages(next);
    try {
      const result = await api.post(endpoint, {
        ...selection,
        messages: next.slice(-7).map(m => ({ ...m, content: m.content.slice(0, 4000) })),
      });
      if (generation.current !== current) return;
      setMessages([...next, { role: "assistant", content: result.reply }]);
    } catch (e) {
      if (generation.current !== current) return;
      setMessages(messages);
      setInput(text);
      setError(e instanceof Error ? e.message : "Réponse indisponible. Réessayez dans un instant.");
    } finally {
      if (generation.current === current) {
        sending.current = false;
        setBusy(false);
      }
    }
  }
  return { messages, input, setInput, ready, busy, error, send, reset };
}
