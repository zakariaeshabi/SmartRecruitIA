import BrandMark from "./BrandMark";
import { Bot, MessagesSquare, Moon, Sun, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  Link,
} from "react-router-dom";
import {
  Bell,
  Briefcase,
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "../context/auth";
import { toast } from "../toast";
import { api } from "../api/client";
import Avatar from "./Avatar";
import AssistantPanel from "./AssistantPanel";
import type { LayoutContext } from "../layoutContext";
import "../dashboard.css";
import "../candidates.css";

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/candidates": {
    title: "Candidats",
    subtitle: "Gérez, analysez et suivez vos talents",
  },
  "/": {
    title: "Tableau de bord",
    subtitle: "Pilotez vos recrutements avec intelligence",
  },
  "/offers": {
    title: "Offres d'emploi",
    subtitle: "Gérez vos offres et suivez vos recrutements",
  },
};

const RECRUITER_NAV = [
  { to: "/", label: "Tableau de bord", icon: LayoutDashboard, end: true },
  { to: "/offers", label: "Offres d'emploi", icon: Briefcase, end: false },
  { to: "/candidates", label: "Candidats", icon: Users, end: false },
  { to: "/ranking", label: "Analyse IA", icon: Sparkles, end: false },
  { to: "/agent", label: "Agent IA", icon: Bot, end: false },
  { to: "/applications", label: "Candidatures", icon: Users, end: false },
  { to: "/interviews", label: "Entretiens", icon: CalendarDays, end: false },
  { to: "/reports", label: "Rapports", icon: Sparkles, end: false },
  { to: "/profile", label: "Mon profil", icon: Users, end: false },
  { to: "/settings", label: "Paramètres", icon: ChevronDown, end: false },
];

interface Notice {
  id: number;
  text: string;
  when: string;
}

function useClickOutside(
  ref: React.RefObject<HTMLElement | null>,
  onOutside: () => void,
) {
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onOutside]);
}

export default function Layout() {
  const { user, logout, refresh } = useAuth();
  const candidate = user?.role === "CANDIDATE";
  const prefix = candidate ? "/candidate" : "";
  const NAV = candidate
    ? [
        {
          to: "/candidate",
          label: "Mon tableau de bord",
          icon: LayoutDashboard,
          end: true,
        },
        {
          to: "/candidate/offers",
          label: "Explorer les offres",
          icon: Briefcase,
          end: false,
        },
        {
          to: "/candidate/applications",
          label: "Mes candidatures",
          icon: Users,
          end: false,
        },
        {
          to: "/candidate/resumes",
          label: "Mes CV",
          icon: Sparkles,
          end: false,
        },
        {
          to: "/candidate/interviews",
          label: "Mes entretiens",
          icon: CalendarDays,
          end: false,
        },
        {
          to: "/candidate/simulation",
          label: "Simulation IA",
          icon: MessagesSquare,
          end: false,
        },
        {
          to: "/candidate/assistant",
          label: "Assistant carrière",
          icon: Bot,
          end: false,
        },
        {
          to: "/candidate/profile",
          label: "Mon profil",
          icon: Users,
          end: false,
        },
        {
          to: "/candidate/settings",
          label: "Paramètres",
          icon: ChevronDown,
          end: false,
        },
      ]
    : RECRUITER_NAV;
  const { pathname } = useLocation();
  const [query, setQuery] = useState({ page: pathname, value: "" });
  const search = query.page === pathname ? query.value : "";
  const [menuOpen, setMenuOpen] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const dark = user?.theme === "dark" || (user?.theme === "system" && systemDark);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  async function switchTheme() {
    if (!user || savingTheme) return;
    setSavingTheme(true);
    try {
      const profile = await api.put("/api/me/preferences", {
        theme: dark ? "light" : "dark",
        notificationsEnabled: user.notificationsEnabled,
        compactView: false,
      });
      await refresh(profile);
    } catch {
      toast("Le thème n’a pas pu être enregistré. Réessayez.", "error");
    } finally {
      setSavingTheme(false);
    }
  }
  useEffect(() => {
    if (!menuOpen) return;
    const desktop = matchMedia("(min-width: 1280px)");
    const close = () => setMenuOpen(false);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    closeButton.current?.focus();
    desktop.addEventListener("change", close);
    window.addEventListener("keydown", escape);
    const opener = menuButton.current;
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("keydown", escape);
      opener?.focus({ preventScroll: true });
    };
  }, [menuOpen]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [noticeError, setNoticeError] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const closeProfile = useCallback(() => setProfileOpen(false), [setProfileOpen]);
  const closeNotif = useCallback(() => setNotifOpen(false), [setNotifOpen]);
  const closeAssistant = useCallback(() => setAssistantOpen(false), [setAssistantOpen]);
  useClickOutside(profileRef, closeProfile);
  useClickOutside(notifRef, closeNotif);

  const loadNotices = useCallback(async () => {
    try {
      const list: {
        id: number;
        message: string;
        createdAt: string;
        read: boolean;
      }[] = await api.get("/api/notifications");
      setNoticeError("");
      setNotices(
        list
          .filter((n) => !n.read)
          .slice(0, 6)
          .map((n) => ({
            id: n.id,
            text: n.message,
            when: new Date(n.createdAt).toLocaleString("fr-FR"),
          })),
      );
    } catch (e) {
      setNoticeError(
        e instanceof Error ? e.message : "Notifications indisponibles",
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/api/notifications")
      .then((list: {id:number;message:string;createdAt:string;read:boolean}[]) => {
        if (!active) return;
        setNoticeError("");
        setNotices(list.filter(n => !n.read).slice(0,6).map(n => ({
          id:n.id,text:n.message,when:new Date(n.createdAt).toLocaleString("fr-FR"),
        })));
      })
      .catch((e: Error) => {if (active) setNoticeError(e.message);});
    const timer = setInterval(() => {
      if (!document.hidden) loadNotices();
    }, 20000);
    return () => {active = false;clearInterval(timer);};
  }, [loadNotices]);

  const navTitle = NAV.find((n) => n.to === pathname)?.label;
  const pageTitle = PAGE_TITLES[pathname] ?? {
    title: navTitle ?? "Votre espace",
    subtitle: candidate
      ? "Avancez vers votre prochaine opportunité"
      : "Vos recrutements, au même endroit",
  };
  const displayName = user?.fullName || "Administrateur";
  const roleLabel =
    user?.role === "ADMIN"
      ? "Administrateur"
      : user?.role === "CANDIDATE"
        ? "Candidat"
        : "Recruteur";
  const context: LayoutContext = { search };

  return (
    <div className="sr-shell">
      <div
        className={"sr-scrim" + (menuOpen ? " show" : "")}
        onClick={() => setMenuOpen(false)}
      />

      <aside
        id="sr-navigation"
        className={"sr-side" + (menuOpen ? " open" : "")}
        aria-label="Navigation principale"
      >
        <div className="sr-brand">
          <BrandMark />
          <span>
            SmartRecruit <b>IA</b>
          </span>
          <button type="button" className="sr-icon-btn sr-menu-close" ref={closeButton}
            aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}><X size={20} /></button>
        </div>

        <nav className="sr-nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              end={item.end}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <item.icon size={20} aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sr-assist">
          <BrandMark assistant size={58} />
          <p>
            Un conseil ou une question sur le recrutement ?
          </p>
          <button
            className="sr-teal-btn"
            onClick={() => {
              setAssistantOpen(true);
              setMenuOpen(false);
            }}
          >
            Poser une question
          </button>
        </div>
      </aside>

      <div className="sr-main" inert={menuOpen}>
        <header className="sr-header">
          <button
            className="sr-icon-btn sr-burger"
            ref={menuButton}
            aria-controls="sr-navigation"
            aria-expanded={menuOpen}
            aria-label="Ouvrir le menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={22} />
          </button>

          {pageTitle ? (
            <div className="sr-title">
              <h1>{pageTitle.title}</h1>
              <p>{pageTitle.subtitle}</p>
            </div>
          ) : (
            <div className="sr-spacer" />
          )}

          {[
            "/",
            "/offers",
            "/candidates",
            "/applications",
            "/candidate/offers",
          ].includes(pathname) && (
            <label className="sr-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                placeholder={
                  pathname.endsWith("/offers")
                    ? "Rechercher une offre…"
                    : "Rechercher un candidat…"
                }
                aria-label="Rechercher"
                value={search}
                onChange={(e) => setQuery({ page: pathname, value: e.target.value })}
              />
            </label>
          )}

          <button type="button" className="sr-icon-btn sr-theme" disabled={savingTheme}
            aria-label={dark ? "Activer le thème clair" : "Activer le thème sombre"}
            title={dark ? "Thème clair" : "Thème sombre"}
            onClick={switchTheme}>
            {dark ? <Sun size={21} /> : <Moon size={21} />}
          </button>
          <div className="sr-pop-wrap" ref={notifRef}>
            <button
              className="sr-icon-btn"
              aria-label="Notifications"
              aria-expanded={notifOpen}
              onClick={() => {
                setNotifOpen(!notifOpen);
                setProfileOpen(false);
                if (!notifOpen) loadNotices();
              }}
            >
              <Bell size={22} />
              {user?.notificationsEnabled && notices.length > 0 && (
                <span className="sr-dot" />
              )}
            </button>
            {notifOpen && (
              <div className="sr-pop" role="menu">
                <h5>Notifications</h5>
                {noticeError && <p className="product-error">{noticeError}</p>}
                {notices.length === 0 ? (
                  <div className="sr-pop-note">
                    Aucune notification pour le moment.
                  </div>
                ) : (
                  notices.map((n) => (
                    <div className="sr-pop-item" key={n.id}>
                      <CalendarDays size={18} aria-hidden="true" />
                      <span className="sr-pop-text">
                        {n.text}
                        <small>{n.when}</small>
                      </span>
                    </div>
                  ))
                )}
                <Link
                  className="sr-pop-item"
                  to={prefix + "/notifications"}
                  onClick={() => setNotifOpen(false)}
                >
                  Voir toutes les notifications
                </Link>
              </div>
            )}
          </div>
          <span className="sr-sep" aria-hidden="true" />

          <div className="sr-pop-wrap" ref={profileRef}>
            <button
              className="sr-profile-btn"
              aria-label="Menu du profil"
              aria-expanded={profileOpen}
              onClick={() => {
                setProfileOpen(!profileOpen);
                setNotifOpen(false);
              }}
            >
              {user?.avatar ? (
                <img
                  className="navbar-photo"
                  src={user.avatar}
                  alt="Votre photo"
                />
              ) : (
                <Avatar name={displayName} size={42} />
              )}
              <div>
                <strong>{displayName}</strong>
                <small>{roleLabel}</small>
              </div>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
            {profileOpen && (
              <div className="sr-pop" role="menu">
                <div className="sr-pop-note">{user?.email}</div>
                <Link
                  className="sr-pop-item"
                  to={prefix + "/profile"}
                  onClick={() => setProfileOpen(false)}
                >
                  Mon profil
                </Link>
                <Link
                  className="sr-pop-item"
                  to={prefix + "/settings"}
                  onClick={() => setProfileOpen(false)}
                >
                  Paramètres
                </Link>
                <Link
                  className="sr-pop-item"
                  to={prefix + "/activity"}
                  onClick={() => setProfileOpen(false)}
                >
                  Historique des activités
                </Link>
                <button
                  className="sr-pop-item"
                  role="menuitem"
                  onClick={() =>
                    logout().catch(() =>
                      toast(
                        "Déconnexion locale effectuée. Le serveur était indisponible pour révoquer les autres sessions.",
                        "error",
                      ),
                    )
                  }
                >
                  <LogOut size={18} aria-hidden="true" /> Déconnexion
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="sr-content">
          <Outlet context={context} />
        </main>
      </div>

      <AssistantPanel key={user?.id} candidate={candidate} open={assistantOpen} onClose={closeAssistant} />
    </div>
  );
}
