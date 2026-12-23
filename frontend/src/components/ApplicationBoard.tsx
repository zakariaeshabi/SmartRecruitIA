import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, Target } from "lucide-react";
import { STATUS_ORDER, statusLabel } from "../candidatesTypes";

import type { Application } from "../hooks/useApplications";

interface Props {
  list: Application[];
  busy: boolean;
  move: (item: Application, value: string) => Promise<void>;
}

export default function ApplicationBoard({ list, busy, move }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState("");
  function stop() {
    setDrag(null);
    setOver("");
  }
  function shift(direction: number) {
    grid.current?.scrollBy({ left: direction * (grid.current.clientWidth * 0.8), behavior: "smooth" });
  }
  return (
    <div className="sr-board">
      <div className="flow-controls">
        <span className="muted">Glissez une carte ou changez son statut dans le menu de la carte.</span>
        <div className="flow-buttons">
          <button aria-label="Étapes précédentes" onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
          <button aria-label="Étapes suivantes" onClick={() => shift(1)}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="flow-lanes" ref={grid} tabIndex={0} role="region" aria-label="Tableau Kanban">
        {STATUS_ORDER.map((stage) => {
          const items = list.filter(a => a.status === stage);
          return (
            <section key={stage} data-stage={stage} className={"flow-lane" + (over === stage ? " targeted" : "")}
              aria-label={statusLabel(stage)}
              onDragOver={e => {
                if (busy || drag === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setOver(stage);
              }}
              onDragLeave={e => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver("");
              }}
              onDrop={e => {
                e.preventDefault();
                const item = list.find(a => a.id === drag);
                stop();
                if (!busy && item && item.status !== stage) void move(item, stage);
              }}>
              <h3><i />{statusLabel(stage)}<span>{items.length}</span></h3>
              {items.map(a => (
                <article className="flow-ticket" key={a.id} data-dragging={drag === a.id}
                  draggable={!busy}
                  onDragStart={e => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(a.id));
                    setDrag(a.id);
                  }}
                  onDragEnd={stop}>
                  <div className="flow-identity">
                    <span aria-hidden="true">{a.candidate.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase()}</span>
                    <strong>{a.candidate}</strong><GripVertical aria-hidden="true" size={16} />
                  </div>
                  <div className="flow-role">{a.offer}</div>
                  <div className="flow-meta">
                    {a.score != null ? <b title="Correspondance du CV avec cette offre"><Target aria-hidden="true" size={14} /> Score · {a.score} %</b> : <small>Non analysé</small>}
                    <time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleDateString("fr-FR", {day:"numeric",month:"short"})}</time>
                  </div>
                  <select aria-label={"Statut de " + a.candidate + " pour " + a.offer} disabled={busy} value={a.status}
                    onChange={e => void move(a, e.target.value)}>
                    {STATUS_ORDER.map(s => <option value={s} key={s}>{statusLabel(s)}</option>)}
                  </select>
                </article>
              ))}
              {!items.length && <div className="flow-target">Déposer ici</div>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
