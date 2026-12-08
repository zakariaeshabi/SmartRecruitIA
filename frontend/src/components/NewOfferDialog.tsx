import { useState } from "react";
import { api } from "../api/client";
import { toast } from "../toast";
import Modal from "./Modal";

const EMPTY = {
  title: "",
  location: "",
  requiredSkills: "",
  description: "",
  status: "OPEN",
};
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.title.trim().length < 3)
    e.title = "L'intitulé du poste doit contenir au moins 3 caractères.";
  if (!f.location.trim()) e.location = "La localisation est obligatoire.";
  if (!f.requiredSkills.trim())
    e.requiredSkills = "Indiquez au moins une compétence (ex : Java, SQL).";
  if (f.description.trim().length < 10)
    e.description = "La description doit contenir au moins 10 caractères.";
  return e;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function NewOfferDialog({ open, onClose, onCreated }: Props) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const set =
    (key: keyof Form) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm({ ...form, [key]: e.target.value });

  const close = () => {
    setForm(EMPTY);
    setErrors({});
    onClose();
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await api.post("/api/offers", form);
      toast("Offre publiée");
      setForm(EMPTY);
      onCreated();
      onClose();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Erreur lors de la publication",
        "error",
      );
    }
    setSaving(false);
  }

  return (
    <Modal open={open} title="Nouvelle offre" onClose={close}>
      <form className="sr-form" onSubmit={submit} noValidate>
        <div className="sr-field">
          <label htmlFor="o-title">Intitulé du poste</label>
          <input
            id="o-title"
            value={form.title}
            onChange={set("title")}
            aria-invalid={!!errors.title}
          />
          {errors.title && (
            <div className="err" role="alert">
              {errors.title}
            </div>
          )}
        </div>
        <div className="sr-field">
          <label htmlFor="o-loc">Localisation</label>
          <input
            id="o-loc"
            value={form.location}
            onChange={set("location")}
            aria-invalid={!!errors.location}
          />
          {errors.location && (
            <div className="err" role="alert">
              {errors.location}
            </div>
          )}
        </div>
        <div className="sr-field">
          <label htmlFor="o-skills">
            Compétences recherchées (séparées par des virgules)
          </label>
          <input
            id="o-skills"
            value={form.requiredSkills}
            onChange={set("requiredSkills")}
            aria-invalid={!!errors.requiredSkills}
          />
          {errors.requiredSkills && (
            <div className="err" role="alert">
              {errors.requiredSkills}
            </div>
          )}
        </div>
        <div className="sr-field">
          <label htmlFor="o-desc">Description du poste</label>
          <textarea
            id="o-desc"
            rows={4}
            value={form.description}
            onChange={set("description")}
            aria-invalid={!!errors.description}
          />
          {errors.description && (
            <div className="err" role="alert">
              {errors.description}
            </div>
          )}
        </div>
        <div className="sr-field">
          <label htmlFor="o-status">Statut</label>
          <select id="o-status" value={form.status} onChange={set("status")}>
            <option value="OPEN">Ouverte</option>
            <option value="CLOSED">Fermée</option>
          </select>
        </div>
        <div className="sr-actions">
          <button type="button" className="sr-ghost" onClick={close}>
            Annuler
          </button>
          <button type="submit" className="sr-primary" disabled={saving}>
            {saving ? "Publication..." : "Publier l'offre"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
