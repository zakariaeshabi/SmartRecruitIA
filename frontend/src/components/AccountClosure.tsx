import { useEffect, useRef, useState, type FormEvent } from "react";
import { Archive, MailCheck, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/auth";
import { toast } from "../toast";

export default function AccountClosure() {
  const { user, token, clear } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const pending = useRef(false);
  const codeInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (sent) codeInput.current?.focus();
  }, [sent]);

  useEffect(() => {
    if (!wait) return;
    const id = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  if (!user || (user.role !== "CANDIDATE" && user.role !== "RECRUITER")) return null;
  const archive = user.role === "CANDIDATE";
  const action = archive ? "ARCHIVE" : "DELETE";
  const Icon = archive ? Archive : Trash2;
  const title = archive ? "Archiver mon compte" : "Supprimer définitivement mon compte";
  const details = archive
    ? "Vous perdrez l’accès à votre espace. Votre profil, vos CV et vos candidatures seront conservés. Les recruteurs garderont accès aux dossiers que vous leur avez transmis."
    : "Votre compte sera supprimé définitivement. Vos offres seront archivées et les entretiens à venir annulés. Les candidats conserveront leur historique.";
  function reset() {
    setSent(wait > 0);
    setError("");
    dialog.current?.querySelector("form")?.reset();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || token !== sessionStorage.getItem("token")) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        await api.post("/api/me/closure/request", { action, password: fields.get("password") });
        form.reset();
        setSent(true);
        setWait(60);
      } else {
        const result = await api.post("/api/me/closure/confirm", { action, code: fields.get("code") });
        if (sessionStorage.getItem("token") === token) {
          dialog.current?.close();
          clear();
          toast(result.message);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La demande a échoué. Veuillez réessayer.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={"account-closure " + (archive ? "archive" : "delete")}>
      <h3>{archive ? "Archivage du compte" : "Suppression du compte"}</h3>
      <p>{details}</p>
      <button type="button" className="closure-action" onClick={() => dialog.current?.showModal()}>
        <Icon size={18} aria-hidden /> {title}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="closure-title"
        aria-describedby="closure-info"
        onCancel={(e) => { if (pending.current) e.preventDefault(); }}
        onClose={reset}
      >
        <div className="closure-heading">
          {sent ? <MailCheck size={26} /> : <Icon size={24} />}
          <button type="button" className="sr-icon-btn" aria-label="Fermer" disabled={busy}
            onClick={() => dialog.current?.close()}><X size={19} /></button>
        </div>
        <h3 id="closure-title">{sent ? "Vérifiez votre adresse email" : title}</h3>
        <p id="closure-info">{details}</p>
        <form className="sr-form" onSubmit={submit}>
          {sent ? (
            <>
              <p role="status">Un code à usage unique a été envoyé à <strong>{user.email}</strong>. Il est valable 10 minutes.</p>
              <label>Code de confirmation
                <input key="code" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
                  autoComplete="one-time-code" required placeholder="6 chiffres" ref={codeInput} />
              </label>
              <button className="closure-retry" type="button" disabled={busy || wait > 0} onClick={reset}>
                Demander un nouveau code{wait ? " dans " + wait + " s" : ""}
              </button>
            </>
          ) : (
            <>
              <p>Un code de confirmation sera envoyé à <strong>{user.email}</strong>. Votre compte restera actif jusqu’à la validation du code.</p>
              <label>Mot de passe actuel
                <input key="password" name="password" type="password" autoComplete="current-password" required maxLength={72} />
              </label>
            </>
          )}
          {error && <div className="product-error" role="alert">{error}</div>}
          <div className="closure-buttons">
            <button type="button" className="sr-ghost" disabled={busy} onClick={() => dialog.current?.close()}>Annuler</button>
            <button type="submit" className={sent ? "closure-action confirm" : "sr-primary"} disabled={busy || (!sent && wait > 0)}>
              {busy ? "Traitement…" : sent ? (archive ? "Confirmer l’archivage" : "Supprimer définitivement")
                : wait > 0 ? "Réessayer dans " + wait + " s" : "Recevoir le code"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
