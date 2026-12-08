import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  FunnelChart,
  Funnel,
  LabelList,
} from "recharts";
import { useRemote } from "../hooks/useRemote";
import { Feedback } from "./CandidateSpace";
import { statusLabel } from "../candidatesTypes";
interface Point {
  name: string;
  value: number;
}
interface Data {
  sources: Point[];
  pipeline: Point[];
  funnel: Point[];
  trend: { month: string; candidates: number; analyses: number }[];
  applications: number;
}
const labels: Record<string, string> = {
  DIRECT: "Directe SmartRecruit",
  PROFILE_SHARE: "Profil partagé",
              CV_IMPORT: "Import de CV",
  MANUAL: "Ajout manuel",
  REFERRAL: "Recommandation",
  DECLARED_EXTERNAL: "Externe déclarée",
  UNKNOWN: "Inconnue",
};
export default function Reports() {
  const remote = useRemote<Data>("/api/stats/dashboard?months=12");
  const d = remote.data;
  return (
    <div className="product-stack">
      <Feedback error={remote.error} loading={remote.loading} />
      <section className="sr-card product-panel">
        <span className="section-tag">MESURER POUR MIEUX COMPRENDRE</span>
        <h2>Rapports de recrutement</h2>
        <p className="muted">
          Indicateurs calculés à partir de vos données PostgreSQL. Aucune
          plateforme externe n’est connectée automatiquement.
        </p>
        <button className="sr-ghost" onClick={remote.load}>
          Actualiser les données
        </button>
      </section>
      {d && (
        <>
          <div className="product-grid">
            <section className="sr-card product-panel">
              <h3>Sources déclarées des candidatures</h3>
              {d.applications ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={d.sources.map((s) => ({
                        ...s,
                        name: labels[s.name] ?? "Inconnue",
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar
                        isAnimationActive={false}
                        dataKey="value"
                        name="Candidatures"
                        fill="#2938d8"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="muted">
                  Aucune candidature enregistrée. Les sources apparaîtront après
                  les premiers envois.
                </p>
              )}
            </section>
            <section className="sr-card product-panel">
              <h3>Répartition actuelle du pipeline</h3>
              {d.applications ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={d.pipeline.map((s) => ({
                        ...s,
                        name: statusLabel(s.name),
                      }))}
                      layout="vertical"
                    >
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={125}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar
                        isAnimationActive={false}
                        dataKey="value"
                        name="Candidatures"
                        fill="#18a99f"
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="muted">Le pipeline est vide.</p>
              )}
            </section>
          </div>
          <div className="product-grid">
            <section className="sr-card product-panel">
              <h3>Activité mensuelle enregistrée</h3>
              {!d.trend.some((p) => p.candidates || p.analyses) ? (
                <p className="muted">
                  Aucune activité enregistrée sur cette période.
                </p>
              ) : (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={d.trend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Line
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="candidates"
                        name="Profils ajoutés"
                        stroke="#2938d8"
                        strokeWidth={2}
                      />
                      <Line
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="analyses"
                        name="Analyses enregistrées"
                        stroke="#18a99f"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            <section className="sr-card product-panel">
              <h3>Parcours documenté des candidatures</h3>
              <p className="sr-note">
                Chaque étape est un sous-ensemble de la précédente : CV présent,
                analyse enregistrée pour cette offre, puis statut « Retenu ».
                Les recrutements sans analyse ne sont pas comptés dans la
                dernière étape.
              </p>
              {d.applications ? (
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <FunnelChart>
                      <Tooltip />
                      <Funnel
                        dataKey="value"
                        data={d.funnel
                          .map((p, i) => ({
                            ...p,
                            label: p.name + " : " + p.value,
                            fill: ["#2938d8", "#3155e7", "#18a99f", "#159574"][
                              i
                            ],
                          }))
                          .filter((p) => p.value > 0)}
                        isAnimationActive={false}
                      >
                        <LabelList
                          position="center"
                          fill="#ffffff"
                          stroke="none"
                          dataKey="label"
                        />
                      </Funnel>
                    </FunnelChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="muted">
                  Les données du parcours apparaîtront après les premières
                  candidatures.
                </p>
              )}
              {d.applications > 0 && (
                <ul className="funnel-values">
                  {d.funnel.map((p) => (
                    <li key={p.name}>
                      <span>{p.name}</span>
                      <strong>{p.value}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
