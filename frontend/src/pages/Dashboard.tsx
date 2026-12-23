import { ApplicationPanel } from "./Applications";
import { InterviewPanel } from "./Interviews";
import { useApplications } from "../hooks/useApplications";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  Briefcase,
  CalendarDays,
  CalendarRange,
  Columns3,
  Gauge,
  Info,
  Plus,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { toast } from "../toast";
import KpiCard from "../components/dashboard/KpiCard";
import TrendChart from "../components/dashboard/TrendChart";
import StatusDonut from "../components/dashboard/StatusDonut";
import RecommendedTable from "../components/dashboard/RecommendedTable";
import UpcomingInterviews from "../components/dashboard/UpcomingInterviews";
import CandidateDetails from "../components/dashboard/CandidateDetails";
import NewOfferDialog from "../components/NewOfferDialog";
import type { DashboardData, TopCandidate } from "../dashboardTypes";
import type { LayoutContext } from "../layoutContext";

const PERIODS = [
  { value: 3, label: "3 derniers mois" },
  { value: 6, label: "6 derniers mois" },
  { value: 12, label: "12 derniers mois" },
];

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement du tableau de bord">
      <div className="sr-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sr-card sr-skel sr-skel-kpi" />
        ))}
      </div>
      <div className="sr-row-2">
        <div className="sr-card sr-skel sr-skel-chart" />
        <div className="sr-card sr-skel sr-skel-chart" />
      </div>
    </div>
  );
}

function Tracking() {
  const apps = useApplications();
  return <div className="product-stack">
    <ApplicationPanel remote={apps} />
    <InterviewPanel apps={apps} embedded />
  </div>;
}

export default function Dashboard() {
  const { search } = useOutletContext<LayoutContext>();
  const navigate = useNavigate();
  const [tracking, setTracking] = useState(false);
  const [months, setMonths] = useState(6);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortDesc, setSortDesc] = useState(true);
  const [selected, setSelected] = useState<TopCandidate | null>(null);
  const [offerOpen, setOfferOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get(`/api/stats/dashboard?months=${months}`)
      .then((d: DashboardData) => {
        setData(d);
        setError("");
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [months]);

  useEffect(() => {
    let active = true;
    api.get("/api/stats/dashboard?months=" + months)
      .then((d: DashboardData) => {
        if (active) { setData(d); setError(""); }
      })
      .catch((e: Error) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [months]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (data?.top ?? []).filter(
      (r) =>
        (statusFilter === "ALL" || r.status === statusFilter) &&
        (!q ||
          r.candidate.toLowerCase().includes(q) ||
          r.offer.toLowerCase().includes(q)),
    );
    return [...filtered].sort((a, b) =>
      sortDesc ? b.score - a.score : a.score - b.score,
    );
  }, [data, search, statusFilter, sortDesc]);

  async function changeStatus(status: string) {
    if (!selected) return;
    try {
      await api.put(`/api/candidates/${selected.candidateId}/status`, {
        status,
      });
      toast("Statut mis à jour");
      setSelected({ ...selected, status });
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Erreur", "error");
    }
  }

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) {
    return (
      <div className="sr-card sr-error">
        <h3>Impossible de charger le tableau de bord</h3>
        <p>{error}</p>
        <button className="sr-primary" onClick={load}>
          Réessayer
        </button>
      </div>
    );
  }
  if (!data) return null;

  const { kpi } = data;
  const delta = kpi.candidatesDelta;

  return (
    <div>
      {error && (
        <div className="product-error" role="alert">
          {error} Les données affichées proviennent du dernier chargement
          réussi.
        </div>
      )}
      <div className="sr-toolbar">
        <div className="flow-switch" role="group" aria-label="Vue du tableau de bord">
          <button aria-pressed={!tracking} onClick={() => { if (tracking) {setTracking(false); load();} }}><Gauge size={16} />Synthèse</button>
          <button aria-pressed={tracking} onClick={() => setTracking(true)}><Columns3 size={16} />Suivi</button>
        </div>
        {!tracking && <label className="sr-select">
          <CalendarRange size={18} aria-hidden="true" />
          <span className="sr-sr-only">Période</span>
          <select
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>}
        <button className="sr-primary" onClick={() => setOfferOpen(true)}>
          <Plus size={18} aria-hidden="true" /> Nouvelle offre
        </button>
      </div>

      {tracking ? <Tracking /> : <>
      <div className="sr-kpis">
        <KpiCard
          title="Profils candidats"
          value={kpi.candidates}
          icon={Users}
          tone="teal"
          badge={
            delta === null ? undefined : `${delta >= 0 ? "+" : ""}${delta} %`
          }
        />
        <KpiCard
          title="Offres actives"
          value={kpi.openOffers}
          icon={Briefcase}
          tone="indigo"
          badge={`${kpi.totalOffers} au total`}
          badgeNeutral
        />
        <KpiCard
          title="Entretiens planifiés"
          value={kpi.interviews}
          icon={CalendarDays}
          tone="blue"
        />
        <KpiCard
          title="Score IA moyen"
          value={kpi.analyses ? `${kpi.avgScore}/100` : "—"}
          icon={Gauge}
          tone="teal"
          badge={`${kpi.analyses} analyses`}
          badgeNeutral
        />
      </div>

      <div className="sr-row-2">
        <TrendChart data={data.trend} />
        <StatusDonut data={data.byStatus} />
      </div>

      <div className="sr-row-3">
        <RecommendedTable
          rows={rows}
          totalCount={data.top.length}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          sortDesc={sortDesc}
          onToggleSort={() => setSortDesc(!sortDesc)}
          onSelect={setSelected}
        />
        <UpcomingInterviews items={data.upcoming} />
      </div>

      <div className="sr-footnote">
        <span>
          <Info size={16} aria-hidden="true" /> Données enregistrées ·
          actualisées au chargement
        </span>
      </div>

      </>}
      <CandidateDetails
        candidate={selected}
        onClose={() => setSelected(null)}
        onStatusChange={changeStatus}
      />
      <NewOfferDialog
        open={offerOpen}
        onClose={() => setOfferOpen(false)}
        onCreated={() => {
          load();
          navigate("/");
        }}
      />
    </div>
  );
}
