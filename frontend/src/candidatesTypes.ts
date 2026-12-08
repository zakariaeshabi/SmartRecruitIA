import { STATUS_META } from "./dashboardTypes";

export interface CandidateView {
  source: string | null;
  notes: string | null;
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  location: string | null;
  jobTitle: string | null;
  experienceYears: number | null;
  createdAt: string | null;
  bestScore: number | null;
  bestOffer: string | null;
  bestOfferId: number | null;
  analyses: number;
  resumes: number;
}

export interface AnalysisView {
  offerId: number;
  offer: string;
  score: number;
  resultJson: string;
  createdAt: string | null;
}

export interface ResumeView {
  id: number;
  fileName: string;
  textLength: number;
  preview: string;
}

export interface OfferOption {
  id: number;
  title: string;
}

export interface CandidatePayload {
  source: string;
  notes: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  jobTitle: string;
  experienceYears: number | null;
  status: string;
}

export const STATUS_ORDER = [
  "NEW",
  "REVIEWING",
  "SHORTLISTED",
  "INTERVIEW",
  "OFFER_SENT",
  "HIRED",
  "REJECTED",
  "ARCHIVED",
];
export const statusLabel = (status: string) =>
  STATUS_META[status]?.label ?? status;

export const SCORE_FILTERS = [
  { value: "ALL", label: "Tous les scores" },
  { value: "90", label: "90 % et plus" },
  { value: "80", label: "80 % à 89 %" },
  { value: "70", label: "70 % à 79 %" },
  { value: "50", label: "50 % à 69 %" },
  { value: "LOW", label: "Moins de 50 %" },
  { value: "NONE", label: "Non analysé" },
];

export function matchesScore(filter: string, score: number | null): boolean {
  if (filter === "ALL") return true;
  if (filter === "NONE") return score === null;
  if (score === null) return false;
  if (filter === "90") return score >= 90;
  if (filter === "80") return score >= 80 && score < 90;
  if (filter === "70") return score >= 70 && score < 80;
  if (filter === "50") return score >= 50 && score < 70;
  return score < 50;
}

export function scoreLevel(score: number): { cls: string; label: string } {
  if (score >= 85) return { cls: "high", label: "excellente" };
  if (score >= 70) return { cls: "good", label: "bonne" };
  if (score >= 50) return { cls: "mid", label: "moyenne" };
  return { cls: "low", label: "faible" };
}

export const SORTS: {
  value: string;
  label: string;
  compare: (a: CandidateView, b: CandidateView) => number;
}[] = [
  { value: "recent", label: "Plus récents", compare: (a, b) => b.id - a.id },
  { value: "old", label: "Plus anciens", compare: (a, b) => a.id - b.id },
  {
    value: "score-desc",
    label: "Score IA décroissant",
    compare: (a, b) => (b.bestScore ?? -1) - (a.bestScore ?? -1),
  },
  {
    value: "score-asc",
    label: "Score IA croissant",
    compare: (a, b) => (a.bestScore ?? 101) - (b.bestScore ?? 101),
  },
  {
    value: "name-asc",
    label: "Nom de A à Z",
    compare: (a, b) => a.fullName.localeCompare(b.fullName, "fr"),
  },
  {
    value: "name-desc",
    label: "Nom de Z à A",
    compare: (a, b) => b.fullName.localeCompare(a.fullName, "fr"),
  },
  {
    value: "exp-desc",
    label: "Expérience décroissante",
    compare: (a, b) => (b.experienceYears ?? -1) - (a.experienceYears ?? -1),
  },
];

export const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export function exportCandidatesCsv(rows: CandidateView[]) {
  const header = [
    "Nom",
    "E-mail",
    "Téléphone",
    "Poste",
    "Offre",
    "Score IA",
    "Statut",
    "Date de candidature",
  ];
  const cell = (value: string | number | null) =>
    `"${String(typeof value === "string" && /^[=+@\-\t\r]/.test(value) ? "'" + value : (value ?? "")).replace(/"/g, '""')}"`;
  const lines = rows.map((c) =>
    [
      c.fullName,
      c.email,
      c.phone,
      c.jobTitle,
      c.bestOffer,
      c.bestScore,
      statusLabel(c.status),
      formatDate(c.createdAt),
    ]
      .map(cell)
      .join(";"),
  );
  const blob = new Blob(
    ["\uFEFF" + [header.map(cell).join(";"), ...lines].join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "candidats.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}
