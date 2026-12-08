import { useEffect, useState } from "react";
import { Save, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";
import { toast } from "../toast";
type Form = {
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  jobTitle: string;
  company: string;
  location: string;
  avatar: string;
  skills: string;
  education: string;
  experience: string;
  bio: string;
};
const blank: Form = {
  fullName: "",
  firstName: "",
  lastName: "",
  phone: "",
  jobTitle: "",
  company: "",
  location: "",
  avatar: "",
  skills: "",
  education: "",
  experience: "",
  bio: "",
};
export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState<Form>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (user)
      setForm(
        Object.fromEntries(
          Object.keys(blank).map((k) => [
            k,
            user[k as keyof typeof user] ?? "",
          ]),
        ) as Form,
      );
  }, [user]);
  const set =
    (key: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.put("/api/me", form);
      await refresh();
      toast("Profil enregistré dans votre compte.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }
  async function photo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 1000000
    ) {
      setError("Choisissez une image PNG, JPEG ou WebP de 1 Mo maximum.");
      return;
    }
    const value = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(f);
    });
    setForm((v) => ({ ...v, avatar: value }));
  }
  const input = (key: keyof Form, label: string, required = false) => (
    <label>
      {label}
      <input
        value={form[key]}
        onChange={set(key)}
        required={required}
        maxLength={key === "phone" ? 30 : 160}
      />
    </label>
  );
  return (
    <section className="sr-card product-panel">
      <div className="product-heading">
        <div>
          <span className="section-tag">VOTRE IDENTITÉ</span>
          <h2>Profil professionnel</h2>
          <p className="muted">
            Ces informations sont enregistrées dans votre compte.
          </p>
        </div>
        <UserRound size={30} />
      </div>
      <form className="sr-form" onSubmit={save}>
        <div className="profile-photo">
          {form.avatar ? (
            <img src={form.avatar} alt="Votre photo" />
          ) : (
            <span>{user?.fullName?.slice(0, 1)}</span>
          )}
          <label>
            Photo de profil
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={photo}
            />
          </label>
          {form.avatar && (
            <button
              type="button"
              className="sr-ghost"
              onClick={() => setForm((v) => ({ ...v, avatar: "" }))}
            >
              Retirer
            </button>
          )}
        </div>
        {input("fullName", "Nom affiché", true)}
        <div className="of-two">
          {input("firstName", "Prénom")}
          {input("lastName", "Nom")}
        </div>
        <div className="of-two">
          {input("phone", "Téléphone")}
          {input("location", "Localisation")}
        </div>
        <div className="of-two">
          {input("jobTitle", "Intitulé professionnel")}
          {input("company", "Entreprise / organisation")}
        </div>
        <label>
          Présentation
          <textarea
            rows={3}
            maxLength={10000}
            value={form.bio}
            onChange={set("bio")}
          />
        </label>
        {user?.role === "CANDIDATE" && (
          <>
            <label>
              Compétences (séparées par des virgules)
              <textarea
                maxLength={10000}
                value={form.skills}
                onChange={set("skills")}
              />
            </label>
            <label>
              Formations
              <textarea
                rows={4}
                maxLength={20000}
                value={form.education}
                onChange={set("education")}
              />
            </label>
            <label>
              Expériences professionnelles
              <textarea
                rows={5}
                maxLength={20000}
                value={form.experience}
                onChange={set("experience")}
              />
            </label>
          </>
        )}
        {error && (
          <div className="product-error" role="alert">
            {error}
          </div>
        )}
        <button className="sr-primary" disabled={busy}>
          <Save size={18} />
          {busy ? "Enregistrement…" : "Enregistrer mon profil"}
        </button>
        <p className="sr-note">
          Adresse email : {user?.email}. Pour la modifier ou changer votre mot
          de passe, ouvrez Paramètres.
        </p>
      </form>
    </section>
  );
}
