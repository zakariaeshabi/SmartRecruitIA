import { api } from "../api/client";
import { useRemote } from "../hooks/useRemote";
import { Feedback } from "./CandidateSpace";
import { toast } from "../toast";
interface Notice {
  id: number;
  message: string;
  read: boolean;
  createdAt: string;
}
export default function Notifications() {
  const remote = useRemote<Notice[]>("/api/notifications", true);
  return (
    <section className="sr-card product-panel">
      <h2>Notifications</h2>
      <Feedback error={remote.error} loading={remote.loading} />
      {(remote.data ?? []).map((n) => (
        <div className={"list-row " + (n.read ? "" : "unread")} key={n.id}>
          <div className="flex-one">
            <strong>{n.message}</strong>
            <small>{new Date(n.createdAt).toLocaleString("fr-FR")}</small>
          </div>
          {!n.read && (
            <button
              className="sr-ghost"
              onClick={() =>
                api
                  .put("/api/notifications/" + n.id + "/read", {})
                  .then(remote.load)
                  .catch((e: Error) => toast(e.message, "error"))
              }
            >
              Marquer comme lue
            </button>
          )}
        </div>
      ))}
      {remote.data?.length === 0 && (
        <p className="muted">
          Aucune notification. Les nouvelles candidatures et les réponses aux
          entretiens apparaîtront ici.
        </p>
      )}
    </section>
  );
}
export function Activity() {
  const remote = useRemote<
    { id: number; action: string; resource: string; createdAt: string }[]
  >("/api/activity", true);
  return (
    <section className="sr-card product-panel">
      <h2>Historique des activités</h2>
      <Feedback error={remote.error} loading={remote.loading} />
      {(remote.data ?? []).map((n) => (
        <div className="list-row" key={n.id}>
          <div>
            <strong>{n.action}</strong>
            <small>{n.resource}</small>
          </div>
          <small>{new Date(n.createdAt).toLocaleString("fr-FR")}</small>
        </div>
      ))}
      {remote.data?.length === 0 && (
        <p className="muted">Aucune activité enregistrée pour le moment.</p>
      )}
    </section>
  );
}
