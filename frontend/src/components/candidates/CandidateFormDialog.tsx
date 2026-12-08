import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import {
  STATUS_ORDER,
  statusLabel,
  type CandidatePayload,
  type CandidateView,
} from "../../candidatesTypes";

interface FormState {
  source: string;
  notes: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  jobTitle: string;
  experienceYears: string;
  status: string;
}

type Errors = Partial<Record<keyof FormState | "file", string>>;

const EMPTY: FormState = {
  source: "MANUAL",
  notes: "",
  fullName: "",
  email: "",
  phone: "",
  location: "",
  jobTitle: "",
  experienceYears: "",
  status: "NEW",
};
const MAX_SIZE = 10 * 1024 * 1024;

function fromCandidate(c: CandidateView | null): FormState {
  if (!c) return EMPTY;
  return {
    source: c.source ?? "UNKNOWN",
    notes: c.notes ?? "",
    fullName: c.fullName,
    email: c.email,
    phone: c.phone ?? "",
    location: c.location ?? "",
    jobTitle: c.jobTitle ?? "",
    experienceYears:
      c.experienceYears === null ? "" : String(c.experienceYears),
    status: c.status,
  };
}

export function validateResumeFile(file: File): string | null {
  if (!/\.(pdf|docx)$/i.test(file.name))
    return "Format non accepté : utilisez un fichier PDF ou DOCX.";
  if (file.size > MAX_SIZE) return "Le fichier dépasse 10 Mo.";
  return null;
}

function validate(f: FormState, file: File | null): Errors {
  const e: Errors = {};
  if (f.fullName.trim().length < 3)
    e.fullName = "Le nom complet doit contenir au moins 3 caractères.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))
    e.email = "Saisissez une adresse e-mail valide.";
  if (f.phone.trim() && !/^[0-9+()\s.-]{6,20}$/.test(f.phone.trim()))
    e.phone = "Numéro de téléphone invalide.";
  if (!f.jobTitle.trim()) e.jobTitle = "Le poste recherché est obligatoire.";
  if (f.experienceYears.trim() && !/^\d{1,2}$/.test(f.experienceYears.trim()))
    e.experienceYears =
      "L'expérience doit être un nombre entier positif ou nul.";
  if (file) {
    const fileError = validateResumeFile(file);
    if (fileError) e.file = fileError;
  }
  return e;
}

interface Props {
  open: boolean;
  candidate: CandidateView | null;
  locations: string[];
  onClose: () => void;
  onSubmit: (
    payload: CandidatePayload,
    id: number | null,
    file: File | null,
  ) => Promise<void>;
}

export default function CandidateFormDialog({
  open,
  candidate,
  locations,
  onClose,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isEdit = candidate !== null;

  useEffect(() => {
    if (open) {
      setForm(fromCandidate(candidate));
      setFile(null);
      setErrors({});
    }
  }, [open, candidate]);

  const set =
    (key: keyof FormState) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate(form, file);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await onSubmit(
        {
          source: form.source,
          notes: form.notes,
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          location: form.location.trim(),
          jobTitle: form.jobTitle.trim(),
          experienceYears:
            form.experienceYears.trim() === ""
              ? null
              : Number(form.experienceYears),
          status: form.status,
        },
        candidate?.id ?? null,
        file,
      );
    } finally {
      setSaving(false);
    }
  }

  const field = (
    key: keyof Errors,
    label: string,
    control: React.ReactNode,
  ) => (
    <div className="sr-field">
      <label htmlFor={`cf-${key}`}>{label}</label>
      {control}
      {errors[key] && (
        <div className="err" role="alert">
          {errors[key]}
        </div>
      )}
    </div>
  );

  return (
    <Modal
      open={open}
      title={isEdit ? "Modifier le candidat" : "Ajouter un candidat"}
      onClose={onClose}
      wide
    >
      <form className="sr-form" noValidate onSubmit={submit}>
        {field(
          "fullName",
          "Nom complet",
          <input
            id="cf-fullName"
            value={form.fullName}
            onChange={set("fullName")}
            aria-invalid={!!errors.fullName}
          />,
        )}
        <div className="of-two">
          {field(
            "email",
            "Adresse e-mail",
            <input
              id="cf-email"
              type="email"
              value={form.email}
              onChange={set("email")}
              aria-invalid={!!errors.email}
            />,
          )}
          {field(
            "phone",
            "Téléphone (facultatif)",
            <input
              id="cf-phone"
              value={form.phone}
              onChange={set("phone")}
              aria-invalid={!!errors.phone}
            />,
          )}
        </div>
        <div className="of-two">
          {field(
            "jobTitle",
            "Poste recherché",
            <input
              id="cf-jobTitle"
              value={form.jobTitle}
              onChange={set("jobTitle")}
              aria-invalid={!!errors.jobTitle}
            />,
          )}
          {field(
            "location",
            "Localisation",
            <>
              <input
                id="cf-location"
                list="cf-loc"
                value={form.location}
                onChange={set("location")}
              />
              <datalist id="cf-loc">
                {locations.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </>,
          )}
        </div>
        <div className="of-two">
          {field(
            "experienceYears",
            "Années d'expérience",
            <input
              id="cf-experienceYears"
              inputMode="numeric"
              value={form.experienceYears}
              onChange={set("experienceYears")}
              aria-invalid={!!errors.experienceYears}
            />,
          )}
          {field(
            "status",
            "Statut",
            <select id="cf-status" value={form.status} onChange={set("status")}>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>,
          )}
        </div>
        {!isEdit &&
          field(
            "file",
            "CV (PDF ou DOCX, 10 Mo maximum, facultatif)",
            <input
              id="cf-file"
              ref={fileRef}
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />,
          )}
        <div className="sr-field">
          <label htmlFor="cf-source">Source traçable</label>
          <select id="cf-source" value={form.source} onChange={set("source")}>
            {Object.entries({
              MANUAL: "Ajout manuel",
              PROFILE_SHARE: "Profil partagé",
              CV_IMPORT: "Importation de CV",
              REFERRAL: "Recommandation",
              DECLARED_EXTERNAL: "Source externe déclarée",
              UNKNOWN: "Source inconnue",
              ...(candidate?.source === "DIRECT"
                ? { DIRECT: "Candidature directe SmartRecruit" }
                : {}),
            }).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="sr-field">
          <label htmlFor="cf-notes">Notes internes</label>
          <textarea
            id="cf-notes"
            rows={4}
            maxLength={10000}
            value={form.notes}
            onChange={set("notes")}
          />
        </div>
        <div className="sr-actions">
          <button type="button" className="sr-ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="sr-primary" disabled={saving}>
            {saving
              ? "Enregistrement..."
              : isEdit
                ? "Enregistrer"
                : "Ajouter le candidat"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
