import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

export default function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sr-overlay" onMouseDown={onClose}>
      <div
        className={"sr-modal" + (wide ? " wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="sr-modal-head">
          <h2>{title}</h2>
          <button
            className="sr-icon-btn"
            aria-label="Fermer la fenêtre"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="sr-modal-body">{children}</div>
      </div>
    </div>
  );
}
