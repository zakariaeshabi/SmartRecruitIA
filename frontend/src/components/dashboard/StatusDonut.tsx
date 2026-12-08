import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { PieChart as PieIcon } from "lucide-react";
import { STATUS_META, type NamedValue } from "../../dashboardTypes";

export default function StatusDonut({ data }: { data: NamedValue[] }) {
  const total = data.reduce((sum, p) => sum + p.value, 0);
  const items = data.map((p) => ({
    name: STATUS_META[p.name]?.label ?? p.name,
    value: p.value,
    color: STATUS_META[p.name]?.color ?? "#94A3B8",
    percent: total ? Math.round((p.value / total) * 100) : 0,
  }));
  return (
    <section className="sr-card" aria-labelledby="donut-title">
      <header className="sr-card-head">
        <h3 id="donut-title">
          <PieIcon size={20} aria-hidden="true" /> Candidats par statut
        </h3>
      </header>
      {total === 0 ? (
        <div className="sr-empty">Aucun candidat pour le moment.</div>
      ) : (
        <div className="sr-donut-wrap">
          <div className="sr-donut">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={68}
                  outerRadius={100}
                  paddingAngle={3}
                  stroke="none"
                >
                  {items.map((i) => (
                    <Cell key={i.name} fill={i.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="sr-donut-center">
              <strong>{total}</strong>
              <span>
                candidats
                <br />
                au total
              </span>
            </div>
          </div>
          <ul className="sr-legend">
            {items.map((i) => (
              <li key={i.name}>
                <i style={{ background: i.color }} />
                <span>{i.name}</span>
                <b>{i.percent} %</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
