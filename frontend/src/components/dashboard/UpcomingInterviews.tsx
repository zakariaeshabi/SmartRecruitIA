import { CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import Avatar from "../Avatar";
import type { UpcomingInterview } from "../../dashboardTypes";

export default function UpcomingInterviews({
  items,
}: {
  items: UpcomingInterview[];
}) {
  return (
    <section className="sr-card" aria-labelledby="iv-title">
      <header className="sr-card-head">
        <h3 id="iv-title">
          <CalendarDays size={20} aria-hidden="true" /> Prochains entretiens
        </h3>
        <Link to="/interviews" className="sr-mini-btn">
          Voir tout
        </Link>
      </header>
      {items.length === 0 ? (
        <div className="sr-empty">
          Aucun entretien planifié. Planifiez-en un depuis la page « Entretiens
          ».
        </div>
      ) : (
        items.map((i, idx) => {
          const d = new Date(i.startsAt);
          return (
            <div className="sr-interview" key={idx}>
              <div className="sr-time">
                {d.toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                <small>
                  {d.toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "short",
                  })}
                </small>
              </div>
              <Avatar name={i.candidate} size={42} />
              <div className="sr-interview-body">
                <strong>{i.candidate}</strong>
                <span>{i.offer}</span>
                <span>
                  {i.status === "CONFIRMED" ? "Confirmé" : "À confirmer"}
                </span>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
