import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/auth";
import { toast } from "../toast";
export default function Settings() {
  const { user, refresh, logout } = useAuth();
  const [theme, setTheme] = useState(user?.theme ?? "light");
  useEffect(() => { setTheme(user?.theme ?? "light"); }, [user?.theme]);
  const [notifications, setNotifications] = useState(
    user?.notificationsEnabled ?? true,
  );
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="product-stack">
      <section className="sr-card product-panel">
        <span className="section-tag">VOTRE EXPÉRIENCE</span>
        <h2>Préférences</h2>
        <form
          className="sr-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const profile = await api.put("/api/me/preferences", {
                theme,
                notificationsEnabled: notifications,
                compactView: false,
              });
              await refresh(profile);
              toast("Préférences enregistrées et appliquées.");
            });
          }}
        >
          <label>
            Apparence
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as typeof theme)}
            >
              <option value="light">Clair</option>
              <option value="dark">Sombre</option>
              <option value="system">Selon mon système</option>
            </select>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
            />
            Recevoir les notifications dans l’application
          </label>
          <button className="sr-primary" disabled={busy}>
            Enregistrer les préférences
          </button>
        </form>
      </section>
      <section className="sr-card product-panel">
        <h2>Mot de passe</h2>
        <form
          className="sr-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api.put("/api/me/password", {
                currentPassword,
                newPassword,
              });
              toast("Mot de passe modifié. Reconnectez-vous.");
              await logout();
            });
          }}
        >
          <label>
            Mot de passe actuel
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label>
            Nouveau mot de passe
            <input
              type="password"
              required
              minLength={10}
              maxLength={72}
              value={newPassword}
              onChange={(e) => setNew(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <button className="sr-primary" disabled={busy}>
            Changer le mot de passe
          </button>
        </form>
      </section>
      <section className="sr-card product-panel">
        <h2>Adresse email</h2>
        <p className="muted">
          La nouvelle adresse doit être vérifiée avant de remplacer{" "}
          {user?.email}.
        </p>
        <form
          className="sr-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const r = await api.post(
                sent ? "/api/me/email/verify" : "/api/me/email",
                sent ? { email, code } : { email },
              );
              toast(r.message);
              if (sent) await logout();
              else setSent(true);
            });
          }}
        >
          <label>
            Nouvelle adresse
            <input
              type="email"
              required
              value={email}
              readOnly={sent}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {sent && (
            <label>
              Code de vérification
              <input
                required
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
              />
            </label>
          )}
          <button className="sr-primary" disabled={busy}>
            {sent ? "Vérifier et enregistrer" : "Envoyer le code"}
          </button>
          {sent && (
            <button
              className="text-button"
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api.post("/api/me/email", { email });
                  toast("Nouveau code envoyé.");
                })
              }
            >
              Renvoyer le code
            </button>
          )}
        </form>
      </section>
      {error && (
        <div className="product-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
