import type { LucideIcon } from "lucide-react";

type Tone = "teal" | "indigo" | "blue";

const TONES: Record<Tone, { from: string; to: string }> = {
  teal: { from: "#5FE8E2", to: "#E6FAF9" },
  indigo: { from: "#8B7CF6", to: "#EFEBFF" },
  blue: { from: "#7FA6FF", to: "#E8F0FF" },
};

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  tone: Tone;
  badge?: string;
  badgeNeutral?: boolean;
}

export default function KpiCard({
  title,
  value,
  icon: Icon,
  tone,
  badge,
  badgeNeutral,
}: KpiCardProps) {
  const gradientId = `wave-${tone}`;
  return (
    <article className="sr-card sr-kpi">
      <div className="sr-kpi-top">
        <span className="sr-kpi-icon">
          <Icon size={22} aria-hidden="true" />
        </span>
        <span className="sr-kpi-title">{title}</span>
      </div>
      <div className="sr-kpi-value">
        <strong>{value}</strong>
        {badge && (
          <span className={"sr-badge" + (badgeNeutral ? " neutral" : "")}>
            {badge}
          </span>
        )}
      </div>
      <svg
        className="sr-wave"
        viewBox="0 0 200 50"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={TONES[tone].from} stopOpacity="0.55" />
            <stop offset="100%" stopColor={TONES[tone].to} stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path
          d="M0 42 C30 34, 55 46, 95 34 S155 14, 200 18 L200 50 L0 50 Z"
          fill={`url(#${gradientId})`}
        />
      </svg>
    </article>
  );
}
