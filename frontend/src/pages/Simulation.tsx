import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Mic, RotateCcw, Send, Sparkles, Square } from "lucide-react";
import { api } from "../api/client";
import { useRemote } from "../hooks/useRemote";
import type { JobOffer } from "../types";

interface Feedback {
  feedback: string;
  generated: boolean;
}
interface Turn extends Feedback {
  question: string;
  answer: string;
}
interface Practice {
  offer: JobOffer;
  questions: string[];
  generated: boolean;
}

interface Dictation {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechApi = new () => Dictation;
const speech = window as Window & { SpeechRecognition?: SpeechApi; webkitSpeechRecognition?: SpeechApi };
const Voice = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;

function Microphone({ onText }: { onText: (value: string) => void }) {
  const input = useRef<Dictation | null>(null);
  const [active, setActive] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => {
    const rec = input.current;
    if (rec) {
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort();
    }
  }, []);
  if (!Voice) return null;
  function dictate() {
    if (input.current) {
      input.current.stop();
      return;
    }
    if (!Voice || !window.confirm("Commencer la dictée ? Le navigateur peut envoyer votre voix à son service de transcription.")) return;
    setFailed(false);
    const rec = new Voice();
    rec.lang = "fr-FR";
    rec.onresult = e => onText(e.results[0][0].transcript);
    rec.onend = () => { input.current = null; setActive(false); };
    rec.onerror = () => setFailed(true);
    try {
      rec.start();
      input.current = rec;
      setActive(true);
    } catch {
      setFailed(true);
    }
  }
  return <>
    {failed && <small role="alert">Dictée indisponible. Saisissez votre réponse au clavier.</small>}
    <button type="button" className="sr-ghost" onClick={dictate}>
      {active ? <><Square size={16}/>Arrêter</> : <><Mic size={16}/>Dicter</>}
    </button>
  </>;
}

export default function Simulation() {
  const offers = useRemote<JobOffer[]>("/api/candidate/offers", true);
  const [params] = useSearchParams();
  const [id, choose] = useState(params.get("offer") ?? "");
  const [useAi, setAi] = useState(true);
  const [session, setSession] = useState<Practice | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = offers.data?.find(o => o.id === Number(id));
  const review = turns[index];
  const done = !!session && index === session.questions.length;
  const withAi = !!session?.generated && turns.every(t => t.generated);
  const heading = useRef<HTMLHeadingElement>(null);
  function focus() {
    requestAnimationFrame(() => heading.current?.focus());
  }
  function reset() {
    if (!done && !window.confirm("Quitter la simulation et effacer les réponses de cette séance ?")) return;
    setSession(null);
    setTurns([]);
    setIndex(0);
    setAnswer("");
    setError("");
    focus();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || done || review) return;
    setBusy(true);
    setError("");
    try {
      if (!session && selected) {
        const result = await api.post("/api/candidate/simulation/start", { offerId: selected.id, useAi });
        setSession({ offer: selected, ...result });
        focus();
      } else if (session && answer.trim()) {
        const question = session.questions[index];
        const feedback: Feedback = await api.post("/api/candidate/simulation/review", {
          offerId: session.offer.id, step: index + 1, question, answer: answer.trim(), useAi: withAi,
        });
        setTurns(current => [...current, { ...feedback, answer: answer.trim(), question }]);
        focus();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La simulation est indisponible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="product-stack practice">
      <section className="sr-card product-panel">
        <div className="flow-controls">
          <h2 tabIndex={-1} ref={heading}>{done ? "Bilan de la simulation" : "Simulation d’entretien IA"}</h2>
          {session && !done && <button className="text-button" onClick={reset} disabled={busy}>Quitter la séance</button>}
        </div>
        {!session ? (
          <form onSubmit={submit} className="sr-form">
            <p>Choisissez une offre pour préparer votre entretien. Vous recevrez un conseil après chaque réponse, puis un bilan des cinq échanges.</p>
            <label>Offre à préparer
              <select required value={id} onChange={e => choose(e.target.value)} disabled={busy}>
                <option value="">Choisir une offre</option>
                {offers.data?.map(o => <option key={o.id} value={o.id}>{o.title}{o.location && " · " + o.location}</option>)}
              </select>
            </label>
            {selected?.requiredSkills && <p className="muted">Compétences demandées · {selected.requiredSkills}</p>}
            {!offers.loading && !offers.error && !selected && id && <p role="alert">Cette offre n’est plus disponible.</p>}
            {offers.loading && <p role="status">Chargement des offres…</p>}
            {offers.data?.length === 0 && <p>Aucune offre ouverte pour le moment.</p>}
            <div className="flow-switch" role="group" aria-label="Mode de simulation">
              <button type="button" disabled={busy} aria-pressed={useAi} onClick={() => setAi(true)}><Sparkles size={16} />Avec IA</button>
              <button type="button" disabled={busy} aria-pressed={!useAi} onClick={() => setAi(false)}>Mode local</button>
            </div>
            <p className="muted">{useAi ?
              "L’offre et vos réponses sont transmises au fournisseur d’IA. Évitez les informations personnelles. En cas d’indisponibilité, la séance continue en mode local." :
              "Les questions et conseils sont produits par SmartRecruit à partir de règles, sans envoi au fournisseur d’IA."}</p>
            <button className="sr-primary" disabled={busy || !selected}>
              {busy ? "Préparation des questions…" : "Commencer la simulation"}<ArrowRight size={18} />
            </button>
          </form>
        ) : (
          <>
            <div className="flow-controls practice-offer">
              <strong>{session.offer.title}</strong>
              <span className="muted">{withAi ? "Avec IA" : useAi ? "IA indisponible · Mode local" : "Mode local"}</span>
            </div>
            {done ? (
              <>
                <p className="practice-success"><CheckCircle2 size={20}/>5 réponses sur 5 · Entraînement terminé</p>
                <p>Relisez les conseils, puis reformulez les passages que vous souhaitez améliorer.</p>
                {turns.map((turn, i) => <details key={i} className="practice-turn" open={i === 0}>
                  <summary>{i + 1}. {turn.question}</summary>
                  <p className="pre-wrap">{turn.answer}</p>
                  <p className="practice-tip">{turn.feedback}</p>
                </details>)}
                <div className="sr-actions">
                  <button className="sr-primary" onClick={reset}><RotateCcw size={16}/>Nouvelle simulation</button>
                  <Link className="sr-ghost" to="/candidate/interviews">Mes entretiens</Link>
                </div>
              </>
            ) : (
              <div aria-live="polite">
                <div className="flow-controls"><b>Question {index + 1} sur 5</b><span>{(index + 1) * 20} %</span></div>
                <progress value={index + 1} max={5} aria-label="Progression de l’entretien" />
                <div className="practice-question"><Sparkles size={22}/><h3>{session.questions[index]}</h3></div>
                {review ? (
                  <>
                    <p className="pre-wrap">{review.answer}</p>
                    <div className="practice-tip"><strong>Conseil pour progresser</strong><p>{review.feedback}</p></div>
                    <button className="sr-primary" onClick={() => { setIndex(index + 1); setAnswer(""); focus(); }}>
                      {index === 4 ? "Voir mon bilan" : "Question suivante"}<ArrowRight size={17}/>
                    </button>
                  </>
                ) : (
                  <form className="sr-form" onSubmit={submit}>
                    <label>Votre réponse
                      <textarea value={answer} required maxLength={2000} rows={5} disabled={busy}
                        onChange={e => setAnswer(e.target.value)} placeholder="Décrivez une situation vécue, ce que vous avez fait et le résultat obtenu." />
                    </label>
                    <div className="flow-controls">
                      <small className="muted">{answer.length} / 2 000</small>
                      {!busy && <Microphone onText={text => setAnswer(a => (a + " " + text).trim().slice(0,2000))}/>}
                      <button className="sr-primary" disabled={busy || !answer.trim()}>
                        <Send size={17}/>{busy ? "Lecture de la réponse…" : "Envoyer ma réponse"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </>
        )}
        {(error || (!session && offers.error)) && <p className="product-error" role="alert">{error || offers.error}</p>}
        <p className="sr-note">Cet entraînement est privé. Le recruteur ne voit ni vos réponses ni votre bilan. SmartRecruit les efface lorsque vous quittez la page.</p>
      </section>
    </div>
  );
}
