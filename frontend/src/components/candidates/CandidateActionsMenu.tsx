import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Archive,
  CalendarPlus,
  Eye,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import type { CandidateView } from "../../candidatesTypes";

export type CandidateAction =
  "view" | "edit" | "schedule" | "archive" | "delete";

const ITEMS: {
  action: CandidateAction;
  label: string;
  icon: LucideIcon;
  danger?: boolean;
}[] = [
  { action: "view", label: "Voir le profil", icon: Eye },
  { action: "edit", label: "Modifier les informations", icon: Pencil },
  { action: "schedule", label: "Planifier un entretien", icon: CalendarPlus },
  { action: "archive", label: "Archiver", icon: Archive },
  { action: "delete", label: "Supprimer", icon: Trash2, danger: true },
];

interface Props {
  candidate: CandidateView;
  onAction: (action: CandidateAction, candidate: CandidateView) => void;
}

export default function CandidateActionsMenu({ candidate, onAction }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="sr-pop-wrap" ref={ref}>
      <button
        className="sr-icon-btn"
        aria-label={`Actions pour ${candidate.fullName}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        <MoreHorizontal size={20} />
      </button>
      {open && (
        <div className="sr-pop of-menu" role="menu">
          {ITEMS.filter(
            (i) => !(i.action === "archive" && candidate.status === "ARCHIVED"),
          ).map((item) => (
            <button
              key={item.action}
              role="menuitem"
              className={"sr-pop-item" + (item.danger ? " danger" : "")}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onAction(item.action, candidate);
              }}
            >
              <item.icon size={17} aria-hidden="true" /> {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
