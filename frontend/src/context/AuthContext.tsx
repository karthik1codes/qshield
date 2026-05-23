import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearSession,
  getDeviceId,
  getStoredEmail,
  getStoredToken,
  getStoredUserId,
  getValidStoredToken,
  isTokenExpired,
  parseJwtPayload,
  SESSION_EXPIRED_EVENT,
  setSession,
} from "../lib/auth";

interface AuthState {
  userId: string | null;
  token: string | null;
  email: string | null;
  deviceId: string;
  isAuthenticated: boolean;
  setUserId: (id: string) => void;
  setToken: (token: string) => void;
  setEmail: (email: string) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

function pruneExpiredSession(): void {
  const token = getStoredToken();
  if (token && isTokenExpired(token)) {
    clearSession();
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  pruneExpiredSession();

  const [userId, setUserIdState] = useState<string | null>(getStoredUserId);
  const [token, setTokenState] = useState<string | null>(getValidStoredToken);
  const [email, setEmailState] = useState<string | null>(getStoredEmail);
  const deviceId = useMemo(() => getDeviceId(), []);

  const signOut = useCallback(() => {
    clearSession();
    setUserIdState(null);
    setTokenState(null);
    setEmailState(null);
  }, []);

  useEffect(() => {
    const onSessionExpired = () => signOut();
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, [signOut]);

  useEffect(() => {
    if (!token) return;
    const exp = parseJwtPayload(token)?.exp;
    if (typeof exp !== "number") return;

    const msUntilExpiry = exp * 1000 - Date.now();
    if (msUntilExpiry <= 0) {
      signOut();
      return;
    }

    const timer = window.setTimeout(signOut, msUntilExpiry);
    return () => window.clearTimeout(timer);
  }, [token, signOut]);

  const setUserId = useCallback((id: string) => {
    localStorage.setItem("qs_user_id", id);
    setUserIdState(id);
  }, []);

  const setToken = useCallback((t: string) => {
    if (isTokenExpired(t)) return;
    localStorage.setItem("qs_token", t);
    setTokenState(t);
  }, []);

  const setEmail = useCallback((e: string) => {
    localStorage.setItem("qs_email", e);
    setEmailState(e);
  }, []);

  const isAuthenticated = Boolean(token) && !isTokenExpired(token);

  const value = useMemo<AuthState>(
    () => ({
      userId,
      token,
      email,
      deviceId,
      isAuthenticated,
      setUserId,
      setToken,
      setEmail,
      signOut,
    }),
    [userId, token, email, deviceId, isAuthenticated, setUserId, setToken, setEmail, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { setSession };
