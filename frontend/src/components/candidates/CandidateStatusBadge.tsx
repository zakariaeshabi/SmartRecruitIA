import type { LucideIcon } from "lucide-react";
import {
  Archive,
  BadgeCheck,
  CalendarDays,
  Check,
  Hourglass,
  Send,
  UserPlus,
  X,
} from "lucide-react";
import { statusLabel } from "../../candidatesTypes";

const ICONS: Record<string, LucideIcon> = {
  NEW: UserPlus,
  REVIEWING: Hourglass,
  SHORTLISTED: Check,
  INTERVIEW: CalendarDays,
  OFFER_SENT: Send,
  HIRED: BadgeCheck,
  REJECTED: X,
  ARCHIVED: Archive,
};

export default function CandidateStatusBadge({ status }: { status: string }) {
  const Icon = ICONS[status] ?? UserPlus;
  return (
    <span className={`sr-pill pill-${status}`}>
      <Icon size={14} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
