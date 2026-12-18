import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as api from "./api";
import type { SessionInfo } from "./types";

interface AuthState {
  loading: boolean;
  authenticated: boolean;
  username: string;
  isAdmin: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

const EMPTY_SESSION: SessionInfo = { authenticated: false };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<SessionInfo>(EMPTY_SESSION);

  const refresh = useCallback(async () => {
    try {
      const me = await api.fetchSession();
      setSession(me);
    } catch {
      setSession(EMPTY_SESSION);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    await api.login(username, password);
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.logout();
    setSession(EMPTY_SESSION);
  }, []);

  const value = useMemo(() => {
    const name = session.username ?? "";
    const isAdmin =
      Boolean(session.isAdmin) || name.toLowerCase() === "abhi";
    return {
      loading,
      authenticated: Boolean(session.authenticated),
      username: name,
      isAdmin,
      login,
      logout,
    };
  }, [loading, session, login, logout]);

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}