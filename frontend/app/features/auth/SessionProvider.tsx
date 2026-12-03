/**
 * Sessão do proprietário (FR-025, FR-026, FR-027; tasks.md T070).
 *
 * Estados:
 *  - `checking`: confirmando com `/auth/me` (nenhum controle de estúdio aparece);
 *  - `anonymous`: visitante;
 *  - `owner`: sessão válida;
 *  - `expired`: a sessão terminou (tempo ou 401). O token já foi descartado, mas os controles do
 *    estúdio continuam montados para preservar o que estava em edição; a próxima ação abre o login.
 */
import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, isApiError, SESSION_INVALID, sessionEvents, tokenStore, type AuthApi } from "@/api";
import { useToast } from "@/components/ui/ToastProvider";
import { profile } from "@/content";
import { LoginDialog } from "./LoginDialog";
import { clearSession, readSession, writeSession } from "./sessionStorage";

export type SessionStatus = "checking" | "anonymous" | "owner" | "expired";

export interface SessionApi {
  status: SessionStatus;
  /** Controles de estúdio montados (`owner` ou `expired`). */
  isStudio: boolean;
  /** Validade (ms) da sessão atual; `null` sem sessão. */
  expiresAt: number | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  openLogin: () => void;
  /** Bloqueio de login por tentativas (ms desde a época), compartilhado entre aberturas do diálogo. */
  lockedUntil: number;
  setLockedUntil: (ms: number) => void;
}

export const SessionContext = createContext<SessionApi | null>(null);

export const SESSION_WARNING_SECONDS = Number(import.meta.env.VITE_SESSION_WARNING_SECONDS) || 300;
export const SESSION_ENDED = "Sua sessão terminou. Entre de novo para continuar.";

/** `setTimeout` aceita no máximo ~24,8 dias; sessões são de 120 min, mas por segurança. */
const MAX_TIMEOUT = 2_147_483_647;

export interface SessionProviderProps {
  children: ReactNode;
  /** Injeção para testes; padrão `api.auth`. */
  authApi?: AuthApi;
  warningSeconds?: number;
}

export function SessionProvider({ children, authApi = api.auth, warningSeconds = SESSION_WARNING_SECONDS }: SessionProviderProps) {
  const toast = useToast();
  const [status, setStatus] = useState<SessionStatus>("checking");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const statusRef = useRef(status);
  statusRef.current = status;
  const authRef = useRef(authApi);
  authRef.current = authApi;

  const openLogin = useCallback(() => setLoginOpen(true), []);

  const discard = useCallback(() => {
    tokenStore.clear();
    clearSession();
    setExpiresAt(null);
  }, []);

  /** Sessão terminou com o estúdio aberto: descarta o token e mantém a tela. */
  const expire = useCallback(
    (openDialog: boolean) => {
      if (statusRef.current !== "owner") return;
      discard();
      setStatus("expired");
      if (openDialog) {
        setLoginOpen(true);
        toast.warning(SESSION_ENDED);
      } else {
        toast.warning(SESSION_ENDED, { label: "Entrar", onClick: () => setLoginOpen(true) });
      }
    },
    [discard, toast],
  );

  // Confirmação ao abrir ou recarregar (FR-025).
  useEffect(() => {
    const stored = readSession();
    if (!stored || stored.expiresAt <= Date.now()) {
      if (stored) clearSession();
      setStatus("anonymous");
      return;
    }
    tokenStore.set(stored.token);
    const controller = new AbortController();
    authRef.current
      .me({ signal: controller.signal })
      .then((me) => {
        const fromServer = Date.parse(me.expires_at);
        const exp = Number.isFinite(fromServer) ? fromServer : stored.expiresAt;
        writeSession({ token: stored.token, expiresAt: exp });
        setExpiresAt(exp);
        setStatus("owner");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        tokenStore.clear();
        // Só um 401 descarta a sessão salva; falha de rede deixa tentar de novo ao recarregar.
        if (isApiError(err) && err.status === 401) clearSession();
        setStatus("anonymous");
      });
    return () => controller.abort();
  }, []);

  // Aviso antes do fim e expiração (FR-026).
  useEffect(() => {
    if (status !== "owner" || expiresAt === null) return;
    const now = Date.now();
    const timers: number[] = [];
    const warnIn = expiresAt - warningSeconds * 1000 - now;
    if (warnIn > 0 && warnIn < MAX_TIMEOUT) {
      const minutes = Math.round(warningSeconds / 60);
      timers.push(
        window.setTimeout(() => {
          toast.warning(`Sua sessão termina em ${minutes} minuto${minutes === 1 ? "" : "s"}.`, {
            label: "Entrar de novo",
            onClick: () => setLoginOpen(true),
          });
        }, warnIn),
      );
    }
    const endIn = expiresAt - now;
    if (endIn <= 0) expire(false);
    else if (endIn < MAX_TIMEOUT) timers.push(window.setTimeout(() => expire(false), endIn));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [status, expiresAt, warningSeconds, toast, expire]);

  // 401 em chamada privada: descarta, abre o login e preserva a tela (FR-026).
  useEffect(() => {
    const onInvalid = () => expire(true);
    sessionEvents.addEventListener(SESSION_INVALID, onInvalid);
    return () => sessionEvents.removeEventListener(SESSION_INVALID, onInvalid);
  }, [expire]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await authRef.current.login(username, password);
      const exp = Date.now() + res.expires_in * 1000;
      tokenStore.set(res.access_token);
      writeSession({ token: res.access_token, expiresAt: exp });
      setExpiresAt(exp);
      setStatus("owner");
      setLoginOpen(false);
      toast.success(`Bem-vindo de volta, ${profile.firstName}`);
    },
    [toast],
  );

  const logout = useCallback(() => {
    discard();
    setStatus("anonymous");
    setLoginOpen(false);
    toast.success("Sessão encerrada");
  }, [discard, toast]);

  const value = useMemo<SessionApi>(
    () => ({
      status,
      isStudio: status === "owner" || status === "expired",
      expiresAt,
      login,
      logout,
      openLogin,
      lockedUntil,
      setLockedUntil,
    }),
    [status, expiresAt, login, logout, openLogin, lockedUntil],
  );

  return (
    <SessionContext.Provider value={value}>
      {children}
      <LoginDialog open={loginOpen} onClose={() => setLoginOpen(false)} />
    </SessionContext.Provider>
  );
}
