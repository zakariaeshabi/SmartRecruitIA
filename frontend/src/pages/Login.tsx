import BrandMark from "../components/BrandMark";
import { useState } from "react";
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
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import "../product.css";
type Mode = "login" | "register" | "verify" | "forgot" | "reset";
export default function Login() {
  const { user, login, acceptSession } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("RECRUITER");
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (user)
    return (
      <Navigate to={user.role === "CANDIDATE" ? "/candidate" : "/"} replace />
    );
  const change = (m: Mode) => {
    setMode(m);
    setError("");
    setMessage("");
    setCode("");
    setPassword("");
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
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
        setMode("verify");
        setMessage(
          "Un code de vérification a été envoyé par email. Il expire dans 10 minutes.",
        );
      }
      if (mode === "verify") {
        const r = await api.post("/api/auth/verify", { email, code });
        await acceptSession(r.token);
      }
      if (mode === "forgot") {
        const r = await api.post("/api/auth/forgot", { email });
        setMode("reset");
        setMessage(r.message);
      }
      if (mode === "reset") {
        const r = await api.post("/api/auth/reset", { email, code, password });
        setMode("login");
        setPassword("");
        setMessage(r.message);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opération impossible");
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setBusy(true);
    setError("");
    try {
      const r = await api.post(
        mode === "reset" ? "/api/auth/forgot" : "/api/auth/resend",
        { email },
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
          <form className="sr-form" onSubmit={submit}>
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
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
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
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
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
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
            <button className="auth-submit" disabled={busy}>
              {busy
                ? "Traitement en cours…"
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
              <button className="text-button" onClick={() => change("forgot")}>
                Mot de passe oublié ?
              </button>
              <button className="text-button" onClick={() => change("verify")}>
                Vérifier mon email
              </button>
              <div className="auth-switch">
                Pas encore de compte ?{" "}
                <button onClick={() => change("register")}>
                  Créer un compte
                </button>
              </div>
            </>
          )}
          {mode !== "login" && (
            <button className="text-button" onClick={() => change("login")}>
              Retour à la connexion
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
