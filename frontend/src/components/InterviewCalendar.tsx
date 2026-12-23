import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { interviewLabel } from "../utils/interviews";

type View = "Jour" | "Semaine" | "Mois";
interface Appointment {
  id: number;
  startsAt: string;
  status: string;
  title: string;
  detail?: string;
}
interface Props {
  events: Appointment[];
  focus: Date;
  setFocus: (date: Date) => void;
  onSlot?: (at: string) => void;
  onOpen: (id: number) => void;
  selected?: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const monday = (d: Date) => plus(d, -((d.getDay() + 6) % 7));
const label = (d: Date, options: Intl.DateTimeFormatOptions) => d.toLocaleDateString("fr-FR", options);
const full = (d: Date) => label(d, {dateStyle: "full"});

export default function InterviewCalendar({ events, onSlot, onOpen, selected, focus, setFocus }: Props) {
  const [mode, setMode] = useState<View>(() => window.matchMedia("(max-width: 700px)").matches ? "Jour" : "Semaine");
  const month = mode === "Mois";
  const week = mode === "Semaine";
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const today = dayKey(now);
  const first = new Date(focus.getFullYear(), focus.getMonth(), 1, 12);
  const start = month ? monday(first) : week ? monday(focus) : focus;
  const last = new Date(focus.getFullYear(), focus.getMonth() + 1, 0, 12);
  const count = month ? Math.ceil((last.getDate() + (first.getDay() + 6) % 7) / 7) * 7 : week ? 7 : 1;
  const days = Array.from({length: count}, (_, i) => plus(start, i));
  const end = days[days.length - 1];
  const title = month ? label(focus, { month:"long", year:"numeric" }) : week ?
    label(start, { day:"numeric", month:"short", ...(start.getFullYear() === end.getFullYear() ? {} : {year:"numeric"}) })
    + " – " + label(end, { day:"numeric", month:"short", year:"numeric" }) : full(focus);
  const active = events.filter(i => i.status !== "CANCELLED" &&
    i.startsAt.slice(0,10) >= dayKey(start) && i.startsAt.slice(0,10) <= dayKey(end))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const hours = [...new Set([9,10,11,12,13,14,15,16,17,...active.map(i => Number(i.startsAt.slice(11,13)))])].sort((a,b) => a-b);
  function move(delta: number) {
    setFocus(month ? new Date(focus.getFullYear(), focus.getMonth() + delta, 1, 12) : plus(focus, delta * count));
  }
  function day(d: Date) {
    setFocus(d);
    setMode("Jour");
  }
  function event(i: Appointment) {
    const time = i.startsAt.slice(11,16);
    const description = [time, i.title, i.detail, interviewLabel(i.status)].filter(Boolean).join(" · ");
    return <button key={i.id} className="cal-event" data-status={i.status}
      aria-pressed={i.id === selected} title={description} aria-label={description} onClick={() => onOpen(i.id)}>
      <b>{time}</b> {i.title}
      {!month && i.detail && <small>{i.detail}</small>}
      {!month && <small>{interviewLabel(i.status)}</small>}
    </button>;
  }
  return <div className="interview-cal">
    <div className="flow-controls">
      <div className="flow-buttons">
        <button aria-label="Période précédente" onClick={() => move(-1)}><ChevronLeft size={18}/></button>
        <button onClick={() => setFocus(new Date())}>Aujourd’hui</button>
        <button aria-label="Période suivante" onClick={() => move(1)}><ChevronRight size={18}/></button>
      </div>
      <strong aria-live="polite">{title}</strong>
      <div className="flow-switch" role="group" aria-label="Affichage du calendrier">
        {(["Jour", "Semaine", "Mois"] as const).map(v => <button key={v} aria-pressed={v === mode}
          onClick={() => setMode(v)}>{v}</button>)}
      </div>
    </div>
    <div className="cal-scroll" tabIndex={0} role="region" aria-label="Calendrier des entretiens">
      <div className={"cal-grid " + (month ? "cal-month" : week ? "cal-week" : "cal-day")}>
        {!month && <div className="cal-head"><CalendarDays size={17} /></div>}
        {days.slice(0,7).map(d => month ?
          <div className="cal-head" key={dayKey(d)}>{label(d,{weekday:"short"})}</div> :
          <button key={dayKey(d)} className="cal-head" data-today={dayKey(d) === today} onClick={() => day(d)}>
            {label(d,{weekday:"short",day:"numeric"})}
          </button>
        )}
        {month ? days.map(d => <div key={dayKey(d)} className="cal-cell" data-muted={d.getMonth() !== focus.getMonth()}>
          <button className="cal-number" data-today={dayKey(d) === today} aria-label={full(d)} onClick={() => day(d)}>{d.getDate()}</button>
          {active.filter(i => i.startsAt.startsWith(dayKey(d))).map(event)}
        </div>) : hours.map(hour =>
          <div key={hour} className="cal-row">
            <div className="cal-hour">{pad(hour)}:00</div>
            {days.map(d => {
              const at = dayKey(d) + "T" + pad(hour);
              const appointments = active.filter(i => i.startsAt.startsWith(at));
              const available = onSlot && new Date(at + ":00").getTime() > now.getTime() &&
                !active.some(i => Math.abs(new Date(i.startsAt).getTime() - new Date(at + ":00").getTime()) < 3600000);
              return <div className="cal-cell" key={at} data-today={dayKey(d) === today}>
                {appointments.map(event)}
                {available && <button className="cal-slot" aria-label={"Planifier le " + full(d) + " à " + pad(hour) + ":00"}
                  onClick={() => onSlot(at + ":00")}>+</button>}
              </div>;
            })}
          </div>
        )}
      </div>
    </div>
    <div className="cal-caption">
      <span>{active.length === 0 ? "Aucun entretien sur cette période." : active.length + (active.length > 1 ? " entretiens" : " entretien")}</span>
      {onSlot ? "Sélectionnez une case libre pour planifier ou un entretien pour le gérer." : "Sélectionnez un entretien pour consulter les détails et répondre."}
    </div>
  </div>;
}
