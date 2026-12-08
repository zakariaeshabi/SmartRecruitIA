import { STATUS_META } from "../../dashboardTypes";

export default function StatusPill({ status }: { status: string }) {
  return (
    <span className={`sr-pill pill-${status}`}>
      {STATUS_META[status]?.label ?? status}
    </span>
  );
}
