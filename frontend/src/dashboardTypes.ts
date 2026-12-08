export interface Kpi {
  candidates: number;
  candidatesDelta: number | null;
  openOffers: number;
  totalOffers: number;
  interviews: number;
  avgScore: number;
  analyses: number;
}

export interface TrendPoint {
  month: string;
  candidates: number;
  analyses: number;
}

export interface NamedValue {
  name: string;
  value: number;
}

export interface TopCandidate {
  candidateId: number;
  candidate: string;
  email: string;
  phone: string;
  status: string;
  offer: string;
  score: number;
  resultJson: string;
}

export interface UpcomingInterview {
  candidate: string;
  offer: string;
  startsAt: string;
  status: string;
}

export interface DashboardData {
  kpi: Kpi;
  trend: TrendPoint[];
  byStatus: NamedValue[];
  top: TopCandidate[];
  upcoming: UpcomingInterview[];
}

export const STATUS_META: Record<string, { label: string; color: string }> = {
  NEW: { label: "Nouveau", color: "#0EA5E9" },
  SHORTLISTED: { label: "Présélectionné", color: "#16A673" },
  INTERVIEW: { label: "Entretien", color: "#3155E7" },
  HIRED: { label: "Recruté", color: "#0B8F5B" },
  REJECTED: { label: "Refusé", color: "#DC2626" },
  REVIEWING: { label: "En analyse", color: "#7C3AED" },
  OFFER_SENT: { label: "Offre envoyée", color: "#14B8A6" },
  ARCHIVED: { label: "Archivé", color: "#94A3B8" },
};
