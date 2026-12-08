import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import type { User } from "../types";
interface AuthCtx {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string;
  login: (email: string, password: string) => Promise<void>;
  acceptSession: (token: string) => Promise<void>;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>({} as AuthCtx);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    sessionStorage.getItem("token"),
  );
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!token);
  const [error, setError] = useState("");
  const clear = () => {
    sessionStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setError("");
    setLoading(false);
  };
  async function refresh() {
    setLoading(true);
    try {
      const u: User = await api.get("/api/me");
      setUser(u);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chargement du compte impossible",
      );
      throw e;
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    localStorage.removeItem("token");
    const expired = () => clear();
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  useEffect(() => {
    let active = true;
    if (token) {
      setLoading(true);
      api
        .get("/api/me")
        .then((u: User) => {
          if (active) {
            setUser(u);
            setError("");
          }
        })
        .catch((e: Error) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [token]);
  async function acceptSession(value: string) {
    sessionStorage.setItem("token", value);
    try {
      const u: User = await api.get("/api/me");
      setUser(u);
      setToken(value);
      setError("");
    } catch (e) {
      clear();
      throw e;
    }
  }
  async function login(email: string, password: string) {
    const r = await api.login(email, password);
    await acceptSession(r.token);
  }
  async function logout() {
    try {
      if (sessionStorage.getItem("token")) await api.post("/api/me/logout", {});
    } finally {
      clear();
    }
  }
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        user?.theme === "dark" || (user?.theme === "system" && media.matches)
          ? "dark"
          : "light";
      document.documentElement.classList.remove("compact");
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [user]);
  return (
    <Ctx.Provider
      value={{
        user,
        token,
        loading,
        error,
        login,
        acceptSession,
        refresh,
        logout,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
