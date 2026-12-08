import { useState } from "react";
import Modal from "../Modal";
import {
  CONTRACTS,
  WORK_MODES,
  type OfferPayload,
  type OfferStatus,
  type OfferView,
} from "../../offersTypes";

type FormState = Omit<OfferPayload, "status">;
type Errors = Partial<Record<keyof FormState, string>>;

const EMPTY: FormState = {
  title: "",
  department: "",
  contractType: "",
  location: "",
  workMode: "Hybride",
  requiredSkills: "",
  description: "",
};

function fromOffer(offer: OfferView | null): FormState {
  if (!offer) return EMPTY;
  return {
    title: offer.title ?? "",
    department: offer.department ?? "",
    contractType: offer.contractType ?? "",
    location: offer.location ?? "",
    workMode: offer.workMode ?? "Hybride",
    requiredSkills: offer.requiredSkills ?? "",
    description: offer.description ?? "",
  };
}

function validate(f: FormState): Errors {
  const e: Errors = {};
  if (f.title.trim().length < 3)
    e.title = "L'intitulé du poste est obligatoire (3 caractères minimum).";
  if (!f.department.trim()) e.department = "Le département est obligatoire.";
  if (!f.contractType) e.contractType = "Le type de contrat est obligatoire.";
  if (!f.location.trim()) e.location = "La localisation est obligatoire.";
  if (!f.requiredSkills.split(",").some((s) => s.trim()))
    e.requiredSkills = "Ajoutez au moins une compétence.";
  if (f.description.trim().length < 20)
    e.description = "La description doit contenir au moins 20 caractères.";
  return e;
}

interface OfferFormDialogProps {
  open: boolean;
  offer: OfferView | null;
  departments: string[];
  locations: string[];
  onClose: () => void;
  onSubmit: (payload: OfferPayload, id: number | null) => Promise<void>;
}

function OfferFormDialogContent({
  open,
  offer,
  departments,
  locations,
  onClose,
  onSubmit,
}: OfferFormDialogProps) {
  const [form, setForm] = useState<FormState>(() => fromOffer(offer));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const isEdit = offer !== null;

  const set =
    (key: keyof FormState) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm({ ...form, [key]: e.target.value });

  async function submitWith(status: OfferStatus) {
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await onSubmit({ ...form, status }, offer?.id ?? null);
    } finally {
      setSaving(false);
    }
  }

  const field = (
    key: keyof FormState,
    label: string,
    control: React.ReactNode,
  ) => (
    <div className="sr-field">
      <label htmlFor={`of-${key}`}>{label}</label>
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
      title={isEdit ? "Modifier l'offre" : "Nouvelle offre"}
      onClose={onClose}
      wide
    >
      <form
        className="sr-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submitWith(isEdit ? (offer.status as OfferStatus) : "OPEN");
        }}
      >
        {field(
          "title",
          "Intitulé du poste",
          <input
            id="of-title"
            value={form.title}
            onChange={set("title")}
            aria-invalid={!!errors.title}
          />,
        )}
        <div className="of-two">
          {field(
            "department",
            "Département",
            <>
              <input
                id="of-department"
                list="dl-dept"
                value={form.department}
                onChange={set("department")}
                aria-invalid={!!errors.department}
              />
              <datalist id="dl-dept">
                {departments.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </>,
          )}
          {field(
            "contractType",
            "Type de contrat",
            <select
              id="of-contractType"
              value={form.contractType}
              onChange={set("contractType")}
              aria-invalid={!!errors.contractType}
            >
              <option value="">Choisir...</option>
              {CONTRACTS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>,
          )}
        </div>
        <div className="of-two">
          {field(
            "location",
            "Localisation",
            <>
              <input
                id="of-location"
                list="dl-loc"
                value={form.location}
                onChange={set("location")}
                aria-invalid={!!errors.location}
              />
              <datalist id="dl-loc">
                {locations.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </>,
          )}
          {field(
            "workMode",
            "Mode de travail",
            <select
              id="of-workMode"
              value={form.workMode}
              onChange={set("workMode")}
            >
              {WORK_MODES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>,
          )}
        </div>
        {field(
          "requiredSkills",
          "Compétences recherchées (séparées par des virgules)",
          <input
            id="of-requiredSkills"
            value={form.requiredSkills}
            onChange={set("requiredSkills")}
            aria-invalid={!!errors.requiredSkills}
          />,
        )}
        {field(
          "description",
          "Description du poste",
          <textarea
            id="of-description"
            rows={5}
            value={form.description}
            onChange={set("description")}
            aria-invalid={!!errors.description}
          />,
        )}

        <div className="sr-actions">
          <button type="button" className="sr-ghost" onClick={onClose}>
            Annuler
          </button>
          {isEdit ? (
            <button type="submit" className="sr-primary" disabled={saving}>
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="sr-ghost"
                disabled={saving}
                onClick={() => submitWith("DRAFT")}
              >
                Enregistrer comme brouillon
              </button>
              <button type="submit" className="sr-primary" disabled={saving}>
                {saving ? "Publication..." : "Publier l'offre"}
              </button>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
}

export default function OfferFormDialog(props: OfferFormDialogProps) {
  return props.open ? <OfferFormDialogContent key={props.offer?.id ?? "new"} {...props} /> : null;
}
