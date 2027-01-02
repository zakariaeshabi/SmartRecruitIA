import AccountClosure from "../components/AccountClosure";
import { useEffect, useRef, useState } from "react";
import { Camera, Save, Trash2, UserRound } from "lucide-react";
import { useAuth } from "../context/auth";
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
  const [form, setForm] = useState<Form>(() => Object.fromEntries(Object.keys(blank).map((k) => [k, user?.[k as keyof typeof user] ?? ""])) as Form);
  const picker = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<Partial<Form>>({});
  const [cvError, setCvError] = useState(false);
  const [declined, setDeclined] = useState(false);
  const touched = useRef(new Set<keyof Form>());
  const saved = useRef(false);

  useEffect(() => {
    if (user?.role !== "CANDIDATE") return;
    let active = true;
    api.get("/api/candidate/profile-from-cv").then((fields: Partial<Form>) => {
      if (!active || saved.current) return;
      const next: Partial<Form> = {};
      for (const key of Object.keys(blank) as (keyof Form)[]) {
        const value = fields[key];
        if (key === "avatar" || touched.current.has(key) || typeof value !== "string") continue;
        if (!String(user[key as keyof typeof user] ?? "").trim() && value.trim()) next[key] = value;
      }
      setSuggestions(next);
      setForm(current => ({ ...current, ...next }));
    }).catch(() => { if (active) setCvError(true); });
    return () => { active = false; };
  }, [user]);

  function toggleSuggestions() {
    setForm(current => {
      const next = { ...current };
      for (const key of Object.keys(suggestions) as (keyof Form)[]) {
        if (touched.current.has(key)) continue;
        if (declined && !current[key]) next[key] = suggestions[key] ?? "";
        if (!declined && current[key] === suggestions[key]) next[key] = "";
      }
      return next;
    });
    setDeclined(!declined);
  }

  const set =
    (key: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      touched.current.add(key);
      setForm((f) => ({ ...f, [key]: value }));
    };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const profile = await api.put("/api/me", form);
      saved.current = true;
      setSuggestions({});
      await refresh(profile);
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
    e.target.value = "";
    setPhotoError("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 1000000
    ) {
      setPhotoError("Choisissez une image PNG, JPEG ou WebP de 1 Mo maximum.");
      return;
    }
    setReading(true);
    try {
      const value = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
      const image = new Image();
      image.src = value;
      await image.decode();
      setForm((v) => ({ ...v, avatar: value }));
    } catch {
      setPhotoError("Impossible de lire cette image. Choisissez un autre fichier.");
    } finally {
      setReading(false);
    }
  }
  const input = (key: keyof Form, label: string, required = false) => (
    <label>
      {label}
      <input
        value={form[key]}
        onChange={set(key)}
        required={required}
        maxLength={key === "phone" ? 30 : key === "firstName" || key === "lastName" ? 80 : 160}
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
        {user?.role === "CANDIDATE" && Object.keys(suggestions).length > 0 && (
          <div className="cv-fill" role="status">
            <div>
              <strong>{declined ? "Suggestions retirées" : "Profil prérempli à partir du dernier CV"}</strong>
              <p>{declined ? "Vos modifications sont conservées." :
                "Seuls les champs vides ont été complétés. Vérifiez les informations avant d’enregistrer."}</p>
            </div>
            <button type="button" className="sr-ghost" disabled={busy} onClick={toggleSuggestions}>
              {declined ? "Réappliquer" : "Retirer les suggestions"}
            </button>
          </div>
        )}
        {cvError && <p className="sr-note" role="status">Lecture du CV indisponible. Vous pouvez remplir votre profil manuellement.</p>}
        <div className="profile-photo">
          {form.avatar ? (
            <img src={form.avatar} alt="Votre photo" />
          ) : (
            <span>{user?.fullName?.slice(0, 1)}</span>
          )}
          <strong id="photo-heading">Photo de profil</strong>
          <div className="photo-actions" role="group" aria-labelledby="photo-heading">
            <input hidden ref={picker} aria-label="Photo de profil" type="file"
              accept="image/png,image/jpeg,image/webp" onChange={photo} />
            <button type="button" className="sr-ghost photo-choose" aria-describedby="photo-info"
              disabled={busy || reading} onClick={() => picker.current?.click()}>
              <Camera size={17} aria-hidden />
              {reading ? "Lecture…" : form.avatar ? "Changer la photo" : "Choisir une photo"}
            </button>
            {form.avatar && (
              <button type="button" className="sr-ghost" disabled={busy || reading}
                onClick={() => { setPhotoError(""); setForm((v) => ({ ...v, avatar: "" })); }}>
                <Trash2 size={16} aria-hidden /> Retirer
              </button>
            )}
          </div>
          <small id="photo-info">PNG, JPEG ou WebP · 1 Mo maximum</small>
          {photoError && <div className="product-error" role="alert">{photoError}</div>}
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
        <button className="sr-primary" disabled={busy || reading}>
          <Save size={18} />
          {busy ? "Enregistrement…" : "Enregistrer mon profil"}
        </button>
        <p className="sr-note">
          Adresse email : {user?.email}. Pour la modifier ou changer votre mot
          de passe, ouvrez Paramètres.
        </p>
      </form>
      <AccountClosure />
    </section>
  );
}
