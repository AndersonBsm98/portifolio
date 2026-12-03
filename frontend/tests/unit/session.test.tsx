import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, emitSessionInvalid, tokenStore } from "@/api/http";
import type { AuthApi, Me } from "@/api/types";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SessionProvider } from "@/features/auth/SessionProvider";
import { SESSION_KEY } from "@/features/auth/sessionStorage";
import { useSession } from "@/features/auth/useSession";

const T0 = new Date("2026-11-29T12:00:00Z").getTime();
const SESSION_S = 600; // 10 min
const WARNING_S = 300; // aviso a 5 min do fim

function Probe() {
  const s = useSession();
  return (
    <div>
      <span data-testid="status">{s.status}</span>
      <span data-testid="studio">{String(s.isStudio)}</span>
      <button onClick={() => void s.login("dev", "dev-nocturne").catch(() => undefined)}>login</button>
      <button onClick={s.logout}>logout</button>
    </div>
  );
}

function fakeAuth(overrides: Partial<AuthApi> = {}): AuthApi {
  return {
    login: vi.fn(async () => ({ access_token: "tok-1", token_type: "bearer", expires_in: SESSION_S })),
    me: vi.fn(async () => ({ id: "u1", username: "dev", expires_at: new Date(T0 + SESSION_S * 1000).toISOString() })),
    ...overrides,
  };
}

function setup(auth: AuthApi = fakeAuth()) {
  render(
    <ToastProvider>
      <SessionProvider authApi={auth} warningSeconds={WARNING_S}>
        <Probe />
      </SessionProvider>
    </ToastProvider>,
  );
  return auth;
}

const status = () => screen.getByTestId("status").textContent;
/** Deixa promessas e efeitos pendentes terminarem. */
const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  window.sessionStorage.clear();
  window.localStorage.clear();
  tokenStore.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("SessionProvider", () => {
  it("sem sessão salva: checking → anonymous, sem chamar /auth/me", async () => {
    const auth = setup();
    await flush();
    expect(status()).toBe("anonymous");
    expect(auth.me).not.toHaveBeenCalled();
  });

  it("com sessão salva: checking → owner depois de /auth/me (nada de estúdio antes)", async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: "salvo", expiresAt: T0 + SESSION_S * 1000 }));
    let resolve!: (v: Me) => void;
    const auth = setup(fakeAuth({ me: vi.fn(() => new Promise<Me>((r) => (resolve = r))) }));
    expect(status()).toBe("checking");
    expect(screen.getByTestId("studio").textContent).toBe("false");
    expect(tokenStore.get()).toBe("salvo");
    await act(async () => resolve({ id: "u1", username: "dev", expires_at: new Date(T0 + SESSION_S * 1000).toISOString() }));
    expect(status()).toBe("owner");
    expect(auth.me).toHaveBeenCalledTimes(1);
  });

  it("/auth/me 401: descarta a sessão salva → anonymous", async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: "velho", expiresAt: T0 + 60_000 }));
    setup(fakeAuth({ me: vi.fn(async (): Promise<Me> => { throw new ApiError({ status: 401, code: "UNAUTHORIZED", message: "" }); }) }));
    await flush();
    expect(status()).toBe("anonymous");
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(tokenStore.get()).toBeNull();
  });

  it("sessão salva já vencida: anonymous sem chamar o backend", async () => {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: "velho", expiresAt: T0 - 1 }));
    const auth = setup();
    await flush();
    expect(status()).toBe("anonymous");
    expect(auth.me).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("login: token e expiresAt em sessionStorage, nunca em localStorage; toast de boas-vindas", async () => {
    setup();
    await flush();
    await act(async () => screen.getByText("login").click());
    expect(status()).toBe("owner");
    expect(tokenStore.get()).toBe("tok-1");
    expect(JSON.parse(window.sessionStorage.getItem(SESSION_KEY) ?? "{}")).toEqual({
      token: "tok-1",
      expiresAt: T0 + SESSION_S * 1000,
    });
    expect(window.localStorage.length).toBe(0);
    expect(screen.getByRole("status")).toHaveTextContent("Bem-vindo de volta, Anderson");
  });

  it("aviso em expiresAt − 5 min, persistente e com ação 'Entrar de novo'", async () => {
    setup();
    await flush();
    await act(async () => screen.getByText("login").click());
    await advance((SESSION_S - WARNING_S) * 1000 - 1000);
    expect(screen.getByRole("status")).not.toHaveTextContent("termina em");
    await advance(1000);
    expect(screen.getByRole("status")).toHaveTextContent("Sua sessão termina em 5 minutos.");
    expect(screen.getByRole("button", { name: "Entrar de novo" })).toBeInTheDocument();
    await advance(10_000); // toast com ação não expira (FR-050)
    expect(screen.getByRole("status")).toHaveTextContent("Sua sessão termina em 5 minutos.");
  });

  it("expiração: descarta token e sessionStorage, mantém o estúdio montado (expired)", async () => {
    setup();
    await flush();
    await act(async () => screen.getByText("login").click());
    await advance(SESSION_S * 1000);
    expect(status()).toBe("expired");
    expect(screen.getByTestId("studio").textContent).toBe("true");
    expect(tokenStore.get()).toBeNull();
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Sua sessão terminou. Entre de novo para continuar.");
  });

  it("evento session:invalid: limpa e abre o login", async () => {
    setup();
    await flush();
    await act(async () => screen.getByText("login").click());
    await act(async () => emitSessionInvalid());
    expect(status()).toBe("expired");
    expect(tokenStore.get()).toBeNull();
    expect(screen.getByRole("dialog", { name: "Entrar no estúdio" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sua sessão terminou. Entre de novo para continuar.");
  });

  it("session:invalid durante a confirmação inicial ou sem sessão é ignorado", async () => {
    setup();
    await flush();
    await act(async () => emitSessionInvalid());
    expect(status()).toBe("anonymous");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("logout: limpa memória e sessionStorage e mostra 'Sessão encerrada'", async () => {
    setup();
    await flush();
    await act(async () => screen.getByText("login").click());
    await act(async () => screen.getByText("logout").click());
    expect(status()).toBe("anonymous");
    expect(screen.getByTestId("studio").textContent).toBe("false");
    expect(tokenStore.get()).toBeNull();
    expect(window.sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Sessão encerrada");
  });
});
