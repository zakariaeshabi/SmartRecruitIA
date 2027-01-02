import { usePaginationKey } from "../hooks/usePaginationKey";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Archive,
  BriefcaseBusiness,
  Download,
  Info,
  LayoutGrid,
  List,
  ListFilter,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  CalendarDays,
} from "lucide-react";
import { api } from "../api/client";
import { toast } from "../toast";
import { useDebounce } from "../hooks/useDebounce";
import KpiCard from "../components/dashboard/KpiCard";
import Modal from "../components/Modal";
import CandidatesTable from "../components/candidates/CandidatesTable";
import CandidateCard from "../components/candidates/CandidateCard";
import CandidatesPagination from "../components/candidates/CandidatesPagination";
import CandidateFormDialog from "../components/candidates/CandidateFormDialog";
import ImportResumesDialog from "../components/candidates/ImportResumesDialog";
import CandidateDetails from "../components/candidates/CandidateDetails";
import type { CandidateAction } from "../components/candidates/CandidateActionsMenu";
import {
  SCORE_FILTERS,
  SORTS,
  STATUS_ORDER,
  exportCandidatesCsv,
  matchesScore,
  statusLabel,
  type CandidatePayload,
  type CandidateView,
  type OfferOption,
} from "../candidatesTypes";
import { normalize } from "../offersTypes";
import type { LayoutContext } from "../layoutContext";

interface Filters {
  status: string;
  offer: string;
  score: string;
  location: string;
}

interface DashKpi {
  candidatesDelta: number | null;
  interviews: number;
}

type ViewMode = "table" | "cards";

const NO_FILTER: Filters = {
  status: "ALL",
  offer: "ALL",
  score: "ALL",
  location: "ALL",
};

function CandidatesSkeleton() {
  return (
    <div aria-busy="true" aria-label="Chargement des candidats">
      <div className="sr-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sr-card sr-skel sr-skel-kpi" />
        ))}
      </div>
      <div className="sr-card sr-skel sr-skel-chart" />
    </div>
  );
}

export default function Candidates() {
  const { search } = useOutletContext<LayoutContext>();
  const query = useDebounce(search, 250);

  const [candidates, setCandidates] = useState<CandidateView[]>([]);
  const [offers, setOffers] = useState<OfferOption[]>([]);
  const [kpi, setKpi] = useState<DashKpi>({
    candidatesDelta: null,
    interviews: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<ViewMode>(() => {
    const saved = localStorage.getItem("candidates-view");
    if (saved === "table" || saved === "cards") return saved;
    return window.innerWidth < 768 ? "cards" : "table";
  });
  const [pageSize, setPageSize] = useState(10);
  const {page, setPage} = usePaginationKey(JSON.stringify([filters, query, sort, pageSize]));
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [detailId, setDetailId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CandidateView | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toDelete, setToDelete] = useState<CandidateView[]>([]);

  const load = useCallback(async () => {
    try {
      const [list, offerList, dash]: [
        CandidateView[],
        OfferOption[],
        { kpi: DashKpi },
      ] = await Promise.all([
        api.get("/api/candidates/summary"),
        api.get("/api/offers"),
        api.get("/api/stats/dashboard?months=1"),
      ]);
      setCandidates(list);
      setOffers(offerList.map((o) => ({ id: o.id, title: o.title })));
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
    Promise.all([api.get("/api/candidates/summary"), api.get("/api/offers"), api.get("/api/stats/dashboard?months=1")])
      .then(([list, offerList, dash]: [CandidateView[], OfferOption[], {kpi: DashKpi}]) => {
        if (!active) return;
        setCandidates(list);setOffers(offerList.map(o => ({id:o.id,title:o.title})));setKpi(dash.kpi);setError("");
      })
      .catch((e: Error) => {if (active) setError(e.message);})
      .finally(() => {if (active) setLoading(false);});
    return () => {active = false;};
  }, []);
  useEffect(() => {
    localStorage.setItem("candidates-view", view);
  }, [view]);

  const locations = useMemo(
    () =>
      [
        ...new Set(
          candidates.map((c) => c.location).filter((l): l is string => !!l),
        ),
      ].sort((a, b) => a.localeCompare(b, "fr")),
    [candidates],
  );

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    const compare =
      SORTS.find((s) => s.value === sort)?.compare ?? SORTS[0].compare;
    return candidates
      .filter((c) => {
        if (filters.status !== "ALL" && c.status !== filters.status)
          return false;
        if (filters.offer !== "ALL" && String(c.bestOfferId) !== filters.offer)
          return false;
        if (filters.location !== "ALL" && c.location !== filters.location)
          return false;
        if (!matchesScore(filters.score, c.bestScore)) return false;
        if (!q) return true;
        return normalize(
          [c.fullName, c.email, c.jobTitle, c.location, c.bestOffer]
            .filter(Boolean)
            .join(" "),
        ).includes(q);
      })
      .sort(compare);
  }, [candidates, filters, query, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(NO_FILTER);
  const detail = candidates.find((c) => c.id === detailId) ?? null;
  const selectedRows = candidates.filter((c) => selected.has(c.id));
  const count = (status: string) =>
    candidates.filter((c) => c.status === status).length;
  const delta = kpi.candidatesDelta;

  const setFilter =
    (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
      setFilters({ ...filters, [key]: e.target.value });
  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      visible.forEach((c) => (checked ? next.add(c.id) : next.delete(c.id)));
      return next;
    });

  async function saveCandidate(
    payload: CandidatePayload,
    id: number | null,
    file: File | null,
  ) {
    try {
      if (id === null) {
        const created: CandidateView = await api.post(
          "/api/candidates/full",
          payload,
        );
        if (file)
          await api.upload(`/api/candidates/${created.id}/resumes`, file);
        toast("Le candidat a été ajouté.");
      } else {
        await api.put(`/api/candidates/${id}/details`, payload);
        toast("Les informations ont été mises à jour.");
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

  async function setStatusFor(rows: CandidateView[], status: string) {
    try {
      for (const c of rows)
        await api.put(`/api/candidates/${c.id}/status`, { status });
      toast(
        rows.length > 1
          ? `${rows.length} candidats passés en « ${statusLabel(status)} ».`
          : "Le statut du candidat a été mis à jour.",
      );
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action impossible", "error");
    }
  }

  async function confirmDelete() {
    if (deleting || !toDelete.length) return;
    setDeleting(true);
    try {
      await api.post("/api/candidates/removal", {
        ids: toDelete.map(c => c.id),
        confirmHistory: true,
      });
      toast(
        toDelete.length > 1
          ? `${toDelete.length} candidats supprimés.`
          : "Candidat supprimé.",
      );
      setSelected((prev) => {
        const next = new Set(prev);
        toDelete.forEach((c) => next.delete(c.id));
        return next;
      });
      if (detailId !== null && toDelete.some((c) => c.id === detailId))
        setDetailId(null);
      setToDelete([]);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Suppression impossible",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  function onAction(action: CandidateAction, candidate: CandidateView) {
    if (action === "view" || action === "schedule") setDetailId(candidate.id);
    else if (action === "edit") {
      setEditing(candidate);
      setFormOpen(true);
    } else if (action === "archive") setStatusFor([candidate], "ARCHIVED");
    else setToDelete([candidate]);
  }

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  if (loading) return <CandidatesSkeleton />;
  if (error && candidates.length === 0) {
    return (
      <div className="sr-card sr-error">
        <h3>Impossible de charger les candidats</h3>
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
      <div className="cd-toolbar">
        <button className="sr-outline" onClick={() => setImportOpen(true)}>
          <Upload size={18} aria-hidden="true" /> Importer des CV
        </button>
        <button className="sr-primary" onClick={openCreate}>
          <Plus size={18} aria-hidden="true" /> Ajouter un candidat
        </button>
      </div>

      <div className="sr-kpis">
        <KpiCard
          title="Total candidats"
          value={candidates.length.toLocaleString("fr-FR")}
          icon={Users}
          tone="teal"
          badge={
            delta === null ? undefined : `${delta >= 0 ? "+" : ""}${delta} %`
          }
        />
        <KpiCard
          title="Nouveaux candidats"
          value={count("NEW")}
          icon={UserPlus}
          tone="indigo"
          badge="à traiter"
          badgeNeutral
        />
        <KpiCard
          title="Présélectionnés"
          value={count("SHORTLISTED")}
          icon={UserCheck}
          tone="teal"
        />
        <KpiCard
          title="Entretiens planifiés"
          value={kpi.interviews}
          icon={CalendarDays}
          tone="blue"
          badge="à venir"
          badgeNeutral
        />
      </div>

      <div
        className="cd-filters"
        role="search"
        aria-label="Filtres des candidats"
      >
        <label className="of-filter">
          <ListFilter size={18} aria-hidden="true" />
          <span className="sr-sr-only">Statut</span>
          <select value={filters.status} onChange={setFilter("status")}>
            <option value="ALL">Tous les statuts</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="of-filter">
          <BriefcaseBusiness size={18} aria-hidden="true" />
          <span className="sr-sr-only">Offre associée</span>
          <select value={filters.offer} onChange={setFilter("offer")}>
            <option value="ALL">Toutes les offres</option>
            {offers.map((o) => (
              <option key={o.id} value={String(o.id)}>
                {o.title}
              </option>
            ))}
          </select>
        </label>
        <label className="of-filter">
          <Sparkles size={18} aria-hidden="true" />
          <span className="sr-sr-only">Score IA</span>
          <select value={filters.score} onChange={setFilter("score")}>
            {SCORE_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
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
          <RotateCcw size={15} aria-hidden="true" /> Réinitialiser (
          {filtered.length} résultat{filtered.length > 1 ? "s" : ""})
        </button>
      )}

      <div className="cd-head">
        <div>
          <h2>
            <Users size={26} aria-hidden="true" /> Liste des candidats
          </h2>
          <p>
            {candidates.length} profil{candidates.length > 1 ? "s" : ""}{" "}
            enregistré{candidates.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="cd-tools">
          <label className="sr-sr-only" htmlFor="cd-sort">
            Trier par
          </label>
          <select
            id="cd-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <div className="cd-toggle" role="group" aria-label="Mode d'affichage">
            <button
              className={view === "table" ? "on" : ""}
              aria-label="Vue tableau"
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              <List size={18} />
            </button>
            <button
              className={view === "cards" ? "on" : ""}
              aria-label="Vue cartes"
              aria-pressed={view === "cards"}
              onClick={() => setView("cards")}
            >
              <LayoutGrid size={18} />
            </button>
          </div>
        </div>
      </div>

      {selectedRows.length > 0 && (
        <div className="cd-bulk" role="region" aria-label="Actions groupées">
          <strong>
            {selectedRows.length} candidat{selectedRows.length > 1 ? "s" : ""}{" "}
            sélectionné{selectedRows.length > 1 ? "s" : ""}
          </strong>
          <label className="sr-sr-only" htmlFor="bulk-status">
            Modifier le statut de la sélection
          </label>
          <select
            id="bulk-status"
            className="sr-mini-select"
            value=""
            onChange={(e) => {
              if (e.target.value) setStatusFor(selectedRows, e.target.value);
            }}
          >
            <option value="">Modifier le statut...</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
          <button
            className="sr-mini-btn"
            onClick={() => exportCandidatesCsv(selectedRows)}
          >
            <Download size={15} aria-hidden="true" /> Exporter CSV
          </button>
          <button
            className="sr-mini-btn"
            onClick={() => setStatusFor(selectedRows, "ARCHIVED")}
          >
            <Archive size={15} aria-hidden="true" /> Archiver
          </button>
          <button
            className="sr-mini-btn"
            onClick={() => setToDelete(selectedRows)}
          >
            <Trash2 size={15} aria-hidden="true" /> Supprimer
          </button>
          <button
            className="sr-mini-btn"
            onClick={() => setSelected(new Set())}
          >
            Désélectionner
          </button>
        </div>
      )}

      {candidates.length === 0 ? (
        <div className="sr-card sr-empty">
          <h3>Aucun candidat enregistré</h3>
          <p>
            Ajoutez un candidat manuellement ou importez des CV pour commencer.
          </p>
          <div className="sr-actions" style={{ justifyContent: "center" }}>
            <button className="sr-primary" onClick={openCreate}>
              Ajouter un candidat
            </button>
            <button className="sr-outline" onClick={() => setImportOpen(true)}>
              Importer des CV
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="sr-card sr-empty">
          <h3>Aucun candidat trouvé</h3>
          <p>
            Essayez de modifier votre recherche ou de réinitialiser les filtres.
          </p>
          <button className="sr-primary" onClick={() => setFilters(NO_FILTER)}>
            Réinitialiser les filtres
          </button>
        </div>
      ) : view === "table" ? (
        <CandidatesTable
          rows={visible}
          selected={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onOpen={(c) => setDetailId(c.id)}
          onAction={onAction}
        />
      ) : (
        <div className="cd-grid">
          {visible.map((c) => (
            <CandidateCard
              key={c.id}
              candidate={c}
              selected={selected.has(c.id)}
              onToggle={toggle}
              onOpen={(x) => setDetailId(x.id)}
              onAction={onAction}
            />
          ))}
        </div>
      )}

      {filtered.length > 0 && (
        <CandidatesPagination
          page={currentPage}
          pageCount={pageCount}
          total={filtered.length}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={setPageSize}
        />
      )}

      <div className="sr-footnote">
        <span>
          <Info size={16} aria-hidden="true" /> Données enregistrées ·
          actualisées au chargement · Couverture des compétences et conseils IA
        </span>
      </div>

      <CandidateDetails
        candidate={detail}
        offers={offers}
        onClose={() => setDetailId(null)}
        onEdit={(c) => {
          setEditing(c);
          setFormOpen(true);
        }}
        onChanged={load}
      />
      <CandidateFormDialog
        open={formOpen}
        candidate={editing}
        locations={locations}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={saveCandidate}
      />
      <ImportResumesDialog
        open={importOpen}
        candidates={candidates}
        onClose={() => setImportOpen(false)}
        onDone={load}
      />

      <Modal
        open={toDelete.length > 0}
        title={
          toDelete.length > 1
            ? "Supprimer ces candidats ?"
            : "Supprimer ce candidat ?"
        }
        onClose={() => { if (!deleting) setToDelete([]); }}
      >
        <div className="of-confirm">
          <p>
            {toDelete.length > 1
              ? `${toDelete.length} candidats`
              : toDelete[0]?.fullName}{" "}
            — la suppression définitive inclut les CV de votre espace, les
            candidatures, les entretiens et les analyses associés.
          </p>
          <p>
            Les comptes personnels et les CV originaux des candidats sont conservés.
            Pour garder votre historique, choisissez plutôt « Archiver ».
          </p>
          <div className="sr-actions">
            <button className="sr-ghost" disabled={deleting} onClick={() => setToDelete([])}>
              Annuler
            </button>
            <button className="sr-primary remove-confirm" disabled={deleting} onClick={confirmDelete}>
              {deleting ? "Suppression…" : "Supprimer définitivement"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
