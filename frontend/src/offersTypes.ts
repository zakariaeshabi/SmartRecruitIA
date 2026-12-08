export type OfferStatus = "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED";

export interface OfferView {
  id: number;
  title: string;
  description: string | null;
  requiredSkills: string | null;
  location: string | null;
  department: string | null;
  contractType: string | null;
  workMode: string | null;
  status: string;
  applications: number;
}

export interface OfferPayload {
  title: string;
  department: string;
  contractType: string;
  location: string;
  workMode: string;
  requiredSkills: string;
  description: string;
  status: OfferStatus;
}

export const STATUS_LABEL: Record<string, string> = {
  OPEN: "Active",
  DRAFT: "Brouillon",
  CLOSED: "Clôturée",
  ARCHIVED: "Archivée",
};

export const CONTRACTS = ["CDI", "CDD", "Stage", "Alternance", "Freelance"];
export const WORK_MODES = ["Présentiel", "Hybride", "Télétravail"];
export const DEFAULT_DEPARTMENTS = ["Tech", "Data", "Design", "Produit", "RH"];
export const PAGE_SIZE = 6;

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export const splitSkills = (skills: string | null) =>
  (skills ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
