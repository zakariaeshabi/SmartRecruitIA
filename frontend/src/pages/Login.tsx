import BrandMark from "../components/BrandMark";
import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Users,
  BriefcaseBusiness,
} from "lucide-react";
import { useAuth } from "../context/auth";
import { api, ApiError } from "../api/client";
import "../product.css";
type Mode = "login" | "register" | "verify" | "forgot" | "reset";
export default function Login() {
  const { user, login, acceptSession } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [address, setAddress] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("RECRUITER");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (user || sessionStorage.getItem("token")) return;
    // Initialise Spring while the user fills the form, without keeping a server awake.
    const controller = new AbortController();
    const start = setTimeout(() => {
      void fetch("/api/health", { signal: controller.signal, cache: "no-store" }).catch(() => {});
    }, 100);
    const stop = setTimeout(() => controller.abort(), 25000);
    return () => { clearTimeout(start); clearTimeout(stop); controller.abort(); };
  }, [user]);
  useEffect(() => {
    if (!busy) return;
    const delay = setTimeout(() => setSlow(true), 3000);
    return () => { clearTimeout(delay); setSlow(false); };
  }, [busy]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (user)
    return (
      <Navigate to={user.role === "CANDIDATE" ? "/candidate" : "/"} replace />
    );
  const change = (m: Mode, nextAddress = emailInput.current?.value.trim() ?? address) => {
    setAddress(nextAddress);
    setMode(m);
    setError("");
    setMessage("");
    setVisible(false);
  };
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    // Password managers can fill the DOM without firing a React change event.
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const code = String(form.get("code") ?? "");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "login") await login(email, password);
      if (mode === "register") {
        await api.post("/api/auth/register", {
          email,
          password,
          fullName,
          role,
        });
        change("verify", email);
        setMessage(
          "Un code de vérification a été envoyé par email. Il expire dans 10 minutes.",
        );
      }
      if (mode === "verify") {
        const r = await api.post("/api/auth/verify", { email, code });
        await acceptSession(r.token, r.user);
      }
      if (mode === "forgot") {
        const r = await api.post("/api/auth/forgot", { email });
        change("reset", email);
        setMessage(r.message + " Le code est propre à ce site. Vérifiez aussi vos courriers indésirables.");
      }
      if (mode === "reset") {
        const r = await api.post("/api/auth/reset", { email, code, password });
        change("login", email);
        setMessage(r.message);
      }
    } catch (e) {
      if (mode === "login" && e instanceof ApiError && e.status === 403) {
        change("verify", email);
        setMessage("Saisissez le code reçu par email ou demandez un nouveau code.");
      } else if (
        mode === "login" && e instanceof ApiError &&
        e.status === 401 && e.message === "Identifiants invalides."
      ) {
        setError("Adresse email ou mot de passe incorrect. Vérifiez les données enregistrées par votre navigateur ou utilisez « Mot de passe oublié ? ».");
      } else {
        setError(e instanceof Error ? e.message : "Opération impossible");
      }
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await api.post(
        mode === "reset" ? "/api/auth/forgot" : "/api/auth/resend",
        { email: address },
      );
      setMessage(r.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      setBusy(false);
    }
  }
  const title = {
    login: "Heureux de vous retrouver.",
    register: "Votre prochain chapitre.",
    verify: "Vérifiez votre adresse.",
    forgot: "Retrouvez votre accès.",
    reset: "Un nouveau départ.",
  }[mode];
  return (
    <div className="auth-shell">
      <section className="auth-story">
        <a className="auth-brand" href="/login">
          <BrandMark size={52} /> SmartRecruit <b>IA</b>
        </a>
        <div className="auth-orbit orbit-one" />
        <div className="auth-orbit orbit-two" />
        <div className="auth-story-copy">
          <span className="auth-eyebrow">
            <Sparkles size={15} /> LE TALENT RENCONTRE L’INTELLIGENCE
          </span>
          <h1>
            Les bonnes personnes.
            <br />
            <em>Les belles opportunités.</em>
          </h1>
          <p>
            Un recrutement plus clair, du premier CV au prochain entretien. Les
            données vous éclairent, l’humain décide.
          </p>
          <div className="auth-capabilities">
            <span>
              <Users size={20} /> Deux espaces, un parcours partagé
            </span>
            <span>
              <BriefcaseBusiness size={20} /> Des candidatures suivies à chaque
              étape
            </span>
            <span>
              <ShieldCheck size={20} /> Des accès séparés, des échanges
              sécurisés
            </span>
          </div>
        </div>
        <small className="auth-footer">
          SMARTRECRUIT AI · PLATEFORME DE RECRUTEMENT
        </small>
      </section>
      <main className="auth-form-side">
        <div className="auth-card">
          <span className="section-tag">VOTRE ESPACE DE RECRUTEMENT</span>
          <h2>{title}</h2>
          <p className="muted">
            {mode === "register"
              ? "Créez votre compte et vérifiez votre email pour commencer."
              : mode === "login"
                ? "Connectez-vous pour poursuivre votre parcours."
                : "Saisissez les informations demandées pour continuer."}
          </p>
          <form key={mode} className="sr-form" onSubmit={submit}>
            {mode === "register" && (
              <>
                <div className="account-choices">
                  <button
                    type="button"
                    className={role === "RECRUITER" ? "selected" : ""}
                    onClick={() => setRole("RECRUITER")}
                  >
                    <BriefcaseBusiness size={22} />
                    Je recrute
                  </button>
                  <button
                    type="button"
                    className={role === "CANDIDATE" ? "selected" : ""}
                    onClick={() => setRole("CANDIDATE")}
                  >
                    <Users size={22} />
                    Je candidate
                  </button>
                </div>
                <label>
                  Nom complet
                  <input
                    required
                    maxLength={160}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                  />
                </label>
              </>
            )}
            <label>
              Adresse email
              <input
                required
                type="email"
                name="email"
                ref={emailInput}
                defaultValue={address}
                autoComplete="username"
                maxLength={254}
                readOnly={mode === "verify" || mode === "reset"}
              />
            </label>
            {(mode === "verify" || mode === "reset") && (
              <label>
                Code reçu par email
                <input
                  required
                  pattern="[0-9]{6}"
                  inputMode="numeric"
                  maxLength={6}
                  name="code"
                  autoComplete="one-time-code"
                />
                <small>
                  6 chiffres · valable 10 minutes · 5 essais maximum
                </small>
              </label>
            )}
            {(mode === "login" || mode === "register" || mode === "reset") && (
              <label>
                {mode === "reset" ? "Nouveau mot de passe" : "Mot de passe"}
                <div className="password-input">
                  <input
                    aria-label={
                      mode === "reset" ? "Nouveau mot de passe" : "Mot de passe"
                    }
                    required
                    type={visible ? "text" : "password"}
                    minLength={mode === "login" ? 1 : 10}
                    maxLength={72}
                    name="password"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                  />
                  <button
                    type="button"
                    aria-label={
                      visible
                        ? "Masquer le mot de passe"
                        : "Afficher le mot de passe"
                    }
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
                {mode !== "login" && <small>10 caractères minimum.</small>}
              </label>
            )}
            {error && (
              <div role="alert" className="product-error">
                {error}
              </div>
            )}
            {message && (
              <div role="status" className="product-success">
                {message}
              </div>
            )}
            {busy && slow && <p className="auth-delay" role="status">
              Le serveur prend quelques secondes à répondre. Vous pouvez rester sur cette page.
            </p>}
            <button className="auth-submit" disabled={busy} aria-busy={busy}>
              {busy
                ? (mode === "login" ? "Connexion en cours…" : "Traitement en cours…")
                : mode === "login"
                  ? "Se connecter"
                  : mode === "register"
                    ? "Créer mon compte"
                    : mode === "verify"
                      ? "Vérifier et continuer"
                      : mode === "forgot"
                        ? "Recevoir un code"
                        : "Enregistrer le mot de passe"}
              <ArrowRight size={18} />
            </button>
          </form>
          {(mode === "verify" || mode === "reset") && (
            <button className="text-button" disabled={busy} onClick={resend}>
              Renvoyer le code
            </button>
          )}
          {mode === "login" && (
            <>
              <button disabled={busy} className="text-button" onClick={() => change("forgot")}>
                Mot de passe oublié ?
              </button>
              <div className="auth-switch">
                Pas encore de compte ?{" "}
                <button disabled={busy} onClick={() => change("register")}>
                  Créer un compte
                </button>
              </div>
            </>
          )}
          {mode !== "login" && (
            <button disabled={busy} className="text-button" onClick={() => change("login")}>
              Retour à la connexion
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
