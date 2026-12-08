import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import type { TrendPoint } from "../../dashboardTypes";

export default function TrendChart({ data }: { data: TrendPoint[] }) {
  const totalCandidates = data.reduce((sum, p) => sum + p.candidates, 0);
  const totalAnalyses = data.reduce((sum, p) => sum + p.analyses, 0);
  return (
    <section className="sr-card" aria-labelledby="trend-title">
      <header className="sr-card-head">
        <h3 id="trend-title">
          <TrendingUp size={20} aria-hidden="true" /> Évolution des profils et
          analyses
        </h3>
      </header>
      <p className="sr-sr-only">
        Sur la période affichée : {totalCandidates} profil(s) et {totalAnalyses}{" "}
        analyse(s) IA.
      </p>
      {totalCandidates === 0 && totalAnalyses === 0 ? (
        <div className="sr-empty">
          Aucune activité enregistrée sur cette période.
        </div>
      ) : (
        <div className="sr-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id="gradCandidates" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3155E7" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#3155E7" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="gradAnalyses" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#18BDB8" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#18BDB8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#E4E8F2" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend iconType="circle" />
              <Area
                type="monotone"
                dataKey="candidates"
                name="Profils ajoutés"
                stroke="#3155E7"
                strokeWidth={2.5}
                fill="url(#gradCandidates)"
                dot={{ r: 4, fill: "#fff", strokeWidth: 2 }}
                activeDot={{ r: 6 }}
              />
              <Area
                type="monotone"
                dataKey="analyses"
                name="Analyses IA"
                stroke="#18BDB8"
                strokeWidth={2.5}
                fill="url(#gradAnalyses)"
                dot={{ r: 4, fill: "#fff", strokeWidth: 2 }}
                activeDot={{ r: 6 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
