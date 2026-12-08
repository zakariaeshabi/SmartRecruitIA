import { useCallback, useEffect, useMemo, useState } from "react";
import { usePaginationKey } from "../hooks/usePaginationKey";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  BriefcaseBusiness,
  CalendarCheck,
  FileText,
  Info,
  Layers,
  ListFilter,
  MapPin,
  Plus,
  RotateCcw,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { toast } from "../toast";
import { useDebounce } from "../hooks/useDebounce";
import KpiCard from "../components/dashboard/KpiCard";
import Modal from "../components/Modal";
import OfferCard, { type OfferAction } from "../components/offers/OfferCard";
import OfferFormDialog from "../components/offers/OfferFormDialog";
import OffersPagination from "../components/offers/OffersPagination";
import {
  CONTRACTS,
  DEFAULT_DEPARTMENTS,
  PAGE_SIZE,
  STATUS_LABEL,
  normalize,
  splitSkills,
  type OfferPayload,
  type OfferView,
} from "../offersTypes";
import type { LayoutContext } from "../layoutContext";

interface Filters {
  status: string;
  department: string;
  contract: string;
  location: string;
}

interface CandidateKpi {
  candidates: number;
  candidatesDelta: number | null;
}

const NO_FILTER: Filters = {
  status: "ALL",
  department: "ALL",
  contract: "ALL",
  location: "ALL",
};

const ACTION_MESSAGES: Record<Exclude<OfferAction, "delete">, string> = {
  duplicate: "Offre dupliquée en brouillon",
  publish: "Offre publiée",
  close: "Offre clôturée",
  archive: "Offre archivée",
};

function unique(values: (string | null)[]): string[] {
  return [
    ...new Set(values.filter((v): v is string => !!v && v.trim() !== "")),
  ].sort((a, b) => a.localeCompare(b, "fr"));
}

function OffersSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement des offres">
      <div className="sr-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sr-card sr-skel sr-skel-kpi" />
        ))}
      </div>
      <div className="of-grid">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="sr-card sr-skel sr-skel-chart" />
        ))}
      </div>
    </div>
  );
}

export default function Offers() {
  const { search } = useOutletContext<LayoutContext>();
  const navigate = useNavigate();
  const query = useDebounce(search, 250);

  const [offers, setOffers] = useState<OfferView[]>([]);
  const [kpi, setKpi] = useState<CandidateKpi>({
    candidates: 0,
    candidatesDelta: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const { page, setPage } = usePaginationKey(JSON.stringify([filters, query]));
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OfferView | null>(null);
  const [toDelete, setToDelete] = useState<OfferView | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, dash]: [OfferView[], { kpi: CandidateKpi }] =
        await Promise.all([
          api.get("/api/offers/summary"),
          api.get("/api/stats/dashboard?months=1"),
        ]);
      setOffers(list);
      setKpi(dash.kpi);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.get("/api/offers/summary"), api.get("/api/stats/dashboard?months=1")])
      .then(([list, dash]: [OfferView[], { kpi: CandidateKpi }]) => {
        if (active) {setOffers(list);setKpi(dash.kpi);setError("");}
      })
      .catch((e: Error) => {if (active) setError(e.message);})
      .finally(() => {if (active) setLoading(false);});
    return () => {active = false;};
  }, []);

  const departments = useMemo(
    () => unique([...DEFAULT_DEPARTMENTS, ...offers.map((o) => o.department)]),
    [offers],
  );
  const locations = useMemo(
    () => unique(offers.map((o) => o.location)),
    [offers],
  );

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return offers.filter((o) => {
      if (filters.status !== "ALL" && o.status !== filters.status) return false;
      if (filters.department !== "ALL" && o.department !== filters.department)
        return false;
      if (filters.contract !== "ALL" && o.contractType !== filters.contract)
        return false;
      if (filters.location !== "ALL" && o.location !== filters.location)
        return false;
      if (!q) return true;
      const haystack = normalize(
        [
          o.title,
          o.department,
          o.location,
          o.contractType,
          o.workMode,
          ...splitSkills(o.requiredSkills),
        ]
          .filter(Boolean)
          .join(" "),
      );
      return haystack.includes(q);
    });
  }, [offers, filters, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(NO_FILTER);
  const count = (status: string) =>
    offers.filter((o) => o.status === status).length;
  const delta = kpi.candidatesDelta;

  const setFilter =
    (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
      setFilters({ ...filters, [key]: e.target.value });

  async function saveOffer(payload: OfferPayload, id: number | null) {
    try {
      if (id === null) {
        await api.post("/api/offers/full", payload);
        toast(
          payload.status === "OPEN"
            ? "L'offre a été publiée avec succès."
            : "Brouillon enregistré.",
        );
      } else {
        await api.put(`/api/offers/${id}/details`, payload);
        toast("L'offre a été mise à jour avec succès.");
      }
      setFormOpen(false);
      setEditing(null);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Échec de l'enregistrement",
        "error",
      );
    }
  }

  async function runAction(action: OfferAction, offer: OfferView) {
    if (action === "delete") {
      setToDelete(offer);
      return;
    }
    try {
      if (action === "duplicate") {
        await api.post(`/api/offers/${offer.id}/duplicate`, {});
      } else {
        const status =
          action === "publish"
            ? "OPEN"
            : action === "close"
              ? "CLOSED"
              : "ARCHIVED";
        await api.put(`/api/offers/${offer.id}/details`, { status });
      }
      toast(ACTION_MESSAGES[action]);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action impossible", "error");
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await api.del(`/api/offers/${toDelete.id}`);
      toast("Offre supprimée");
      setToDelete(null);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Suppression impossible",
        "error",
      );
    }
  }

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (offer: OfferView) => {
    setEditing(offer);
    setFormOpen(true);
  };

  if (loading) return <OffersSkeleton />;
  if (error && offers.length === 0) {
    return (
      <div className="sr-card sr-error">
        <h3>Impossible de charger les offres</h3>
        <p>{error}</p>
        <button
          className="sr-primary"
          onClick={() => {
            setLoading(true);
            load();
          }}
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="product-error" role="alert">
          {error} Les données affichées proviennent du dernier chargement
          réussi.
        </div>
      )}
      <div className="sr-toolbar of-toolbar">
        <button className="sr-primary" onClick={openCreate}>
          <Plus size={18} aria-hidden="true" /> Nouvelle offre
        </button>
      </div>

      <div className="sr-kpis">
        <KpiCard
          title="Offres actives"
          value={count("OPEN")}
          icon={BriefcaseBusiness}
          tone="blue"
          badge={`${offers.length} au total`}
          badgeNeutral
        />
        <KpiCard
          title="Brouillons"
          value={count("DRAFT")}
          icon={FileText}
          tone="indigo"
        />
        <KpiCard
          title="Offres clôturées"
          value={count("CLOSED")}
          icon={CalendarCheck}
          tone="blue"
        />
        <KpiCard
          title="Candidatures reçues"
          value={kpi.candidates.toLocaleString("fr-FR")}
          icon={Users}
          tone="teal"
          badge={
            delta === null ? undefined : `${delta >= 0 ? "+" : ""}${delta} %`
          }
        />
      </div>

      <div className="of-filters" role="search" aria-label="Filtres des offres">
        <label className="of-filter">
          <ListFilter size={18} aria-hidden="true" />
          <span className="sr-sr-only">Statut</span>
          <select value={filters.status} onChange={setFilter("status")}>
            <option value="ALL">Tous les statuts</option>
            {Object.entries(STATUS_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="of-filter">
          <Layers size={18} aria-hidden="true" />
          <span className="sr-sr-only">Département</span>
          <select value={filters.department} onChange={setFilter("department")}>
            <option value="ALL">Tous les départements</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="of-filter">
          <FileText size={18} aria-hidden="true" />
          <span className="sr-sr-only">Type de contrat</span>
          <select value={filters.contract} onChange={setFilter("contract")}>
            <option value="ALL">Tous les contrats</option>
            {CONTRACTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="of-filter">
          <MapPin size={18} aria-hidden="true" />
          <span className="sr-sr-only">Localisation</span>
          <select value={filters.location} onChange={setFilter("location")}>
            <option value="ALL">Toutes les localisations</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      {filtersActive && (
        <button className="of-reset" onClick={() => setFilters(NO_FILTER)}>
          <RotateCcw size={15} aria-hidden="true" /> Réinitialiser les filtres
        </button>
      )}

      <h2 className="of-section-title">
        <BriefcaseBusiness size={28} aria-hidden="true" /> Vos offres
      </h2>

      {offers.length === 0 ? (
        <div className="sr-card sr-empty">
          <p>Vous n'avez encore publié aucune offre.</p>
          <button className="sr-primary" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" /> Créer une offre
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="sr-card sr-empty">
          <h3>Aucune offre trouvée</h3>
          <p>
            Essayez de modifier votre recherche ou de réinitialiser les filtres.
          </p>
          <div className="sr-actions" style={{ justifyContent: "center" }}>
            <button className="sr-ghost" onClick={() => setFilters(NO_FILTER)}>
              Réinitialiser les filtres
            </button>
            <button className="sr-primary" onClick={openCreate}>
              Créer une offre
            </button>
          </div>
        </div>
      ) : (
        <div className="of-grid">
          {visible.map((o) => (
            <OfferCard
              key={o.id}
              offer={o}
              onEdit={openEdit}
              onAction={runAction}
              onCandidates={(offer) =>
                navigate(`/applications?offer=${offer.id}`)
              }
            />
          ))}
        </div>
      )}

      {filtered.length > 0 && (
        <OffersPagination
          page={currentPage}
          pageCount={pageCount}
          total={filtered.length}
          pageSize={PAGE_SIZE}
          onPage={setPage}
        />
      )}

      <div className="sr-footnote">
        <span>
          <Info size={16} aria-hidden="true" /> Données enregistrées ·
          actualisées au chargement
        </span>
      </div>

      <OfferFormDialog
        open={formOpen}
        offer={editing}
        departments={departments}
        locations={locations}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={saveOffer}
      />

      <Modal
        open={toDelete !== null}
        title="Supprimer cette offre ?"
        onClose={() => setToDelete(null)}
      >
        <div className="of-confirm">
          <p>
            Cette action supprimera définitivement l'offre « {toDelete?.title} »
            ainsi que son historique de scores. Elle est irréversible.
          </p>
          <div className="sr-actions">
            <button className="sr-ghost" onClick={() => setToDelete(null)}>
              Annuler
            </button>
            <button className="sr-primary" onClick={confirmDelete}>
              Supprimer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
