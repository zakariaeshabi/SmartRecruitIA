import { createContext, useContext } from "react";
import type { User } from "../types";
interface AuthCtx {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string;
  login: (email: string, password: string) => Promise<void>;
  acceptSession: (token: string, profile?: User) => Promise<void>;
  refresh: (profile?: User) => Promise<void>;
  clear: () => void;
  logout: () => Promise<void>;
}
export const Ctx = createContext<AuthCtx>({} as AuthCtx);

export const useAuth = () => useContext(Ctx);
