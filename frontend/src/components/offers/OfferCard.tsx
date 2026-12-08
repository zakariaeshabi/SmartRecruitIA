import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Archive,
  BriefcaseBusiness,
  Check,
  Clock,
  Copy,
  Layers,
  Lock,
  MapPin,
  Monitor,
  MoreHorizontal,
  Pencil,
  Rocket,
  Trash2,
  Users,
} from "lucide-react";
import { STATUS_LABEL, splitSkills, type OfferView } from "../../offersTypes";

export type OfferAction =
  "duplicate" | "publish" | "close" | "archive" | "delete";

interface OfferCardProps {
  offer: OfferView;
  onEdit: (offer: OfferView) => void;
  onAction: (action: OfferAction, offer: OfferView) => void;
  onCandidates: (offer: OfferView) => void;
}

const STATUS_ICON: Record<string, LucideIcon> = {
  OPEN: Check,
  DRAFT: Clock,
  CLOSED: Lock,
  ARCHIVED: Archive,
};

interface MenuItem {
  action: OfferAction;
  label: string;
  icon: LucideIcon;
  danger?: boolean;
}

export default function OfferCard({
  offer,
  onEdit,
  onAction,
  onCandidates,
}: OfferCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const StatusIcon = STATUS_ICON[offer.status] ?? Clock;
  const skills = splitSkills(offer.requiredSkills);
  const shown = skills.slice(0, 3);
  const extra = skills.length - shown.length;

  const meta: { icon: LucideIcon; value: string | null }[] = [
    { icon: Layers, value: offer.department },
    { icon: MapPin, value: offer.location },
    { icon: BriefcaseBusiness, value: offer.contractType },
    { icon: Monitor, value: offer.workMode },
  ];

  const items: MenuItem[] = [
    { action: "duplicate", label: "Dupliquer", icon: Copy },
    ...(offer.status === "DRAFT"
      ? [{ action: "publish" as const, label: "Publier", icon: Rocket }]
      : []),
    ...(offer.status === "OPEN"
      ? [{ action: "close" as const, label: "Clôturer", icon: Lock }]
      : []),
    ...(offer.status !== "ARCHIVED"
      ? [{ action: "archive" as const, label: "Archiver", icon: Archive }]
      : []),
    { action: "delete", label: "Supprimer", icon: Trash2, danger: true },
  ];

  return (
    <article className="sr-card of-card">
      <header className="of-head">
        <span className="of-icon">
          <BriefcaseBusiness size={20} aria-hidden="true" />
        </span>
        <h3 title={offer.title}>{offer.title}</h3>
        <span className={`of-badge of-badge-${offer.status}`}>
          <StatusIcon size={14} aria-hidden="true" />
          {STATUS_LABEL[offer.status] ?? offer.status}
        </span>
        <div className="sr-pop-wrap" ref={menuRef}>
          <button
            className="sr-icon-btn"
            aria-label={`Actions pour l'offre ${offer.title}`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <MoreHorizontal size={20} />
          </button>
          {menuOpen && (
            <div className="sr-pop of-menu" role="menu">
              {items.map((item) => (
                <button
                  key={item.action}
                  role="menuitem"
                  className={"sr-pop-item" + (item.danger ? " danger" : "")}
                  onClick={() => {
                    setMenuOpen(false);
                    onAction(item.action, offer);
                  }}
                >
                  <item.icon size={17} aria-hidden="true" /> {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="of-meta">
        {meta
          .filter((m) => m.value)
          .map((m, i) => (
            <span key={i}>
              <m.icon size={16} aria-hidden="true" />
              {m.value}
            </span>
          ))}
      </div>

      <div className="of-tags">
        {shown.map((s) => (
          <span className="of-tag" key={s}>
            {s}
          </span>
        ))}
        {extra > 0 && <span className="of-tag">+{extra}</span>}
      </div>

      <div className="of-actions">
        <button className="sr-primary" onClick={() => onCandidates(offer)}>
          <Users size={17} aria-hidden="true" /> Voir les candidats (
          {offer.applications})
        </button>
        <button className="sr-ghost" onClick={() => onEdit(offer)}>
          <Pencil size={16} aria-hidden="true" /> Modifier
        </button>
      </div>
    </article>
  );
}
