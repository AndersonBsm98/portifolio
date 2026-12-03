/**
 * Login simulado (research §11; tasks.md T069). Credencial de desenvolvimento: `dev` / `dev-nocturne`.
 *
 * O token carrega a própria validade (`mock.<expiraEmMs>.nocturne`), então continua valendo depois
 * de recarregar a página, como o JWT real. Datas vêm de `Date.now()` (o relógio do Playwright
 * consegue avançá-las nos testes de expiração).
 */
import { emitSessionInvalid, tokenStore } from "../http";
import type { AuthApi } from "../types";
import { delay } from "./db";
import { mockError } from "./errors";

export const MOCK_USERNAME = "dev";
export const MOCK_PASSWORD = "dev-nocturne";
const MAX_FAILURES = 5;
const LOCK_SECONDS = 900;
const SIGNATURE = "nocturne";

function sessionSeconds(): number {
  const v = Number(import.meta.env.VITE_MOCK_SESSION_SECONDS);
  return Number.isFinite(v) && v > 0 ? v : 7200;
}

let failures = 0;
let lockedUntil = 0;

/** Validade (ms) de um token do mock, ou `null` se inválido. */
export function tokenExpiry(token: string | null): number | null {
  if (!token) return null;
  const [prefix, exp, sig] = token.split(".");
  if (prefix !== "mock" || sig !== SIGNATURE) return null;
  const ms = Number(exp);
  return Number.isFinite(ms) ? ms : null;
}

/** `true` se o token atual existe e não expirou. */
export function hasValidSession(): boolean {
  const exp = tokenExpiry(tokenStore.get());
  return exp !== null && exp > Date.now();
}

/**
 * Para chamadas privadas: sem token → `false` (leitura pública); token inválido ou expirado → 401
 * `UNAUTHORIZED` e o evento `session:invalid`, como o adaptador real.
 */
export function requireSessionIfToken(): boolean {
  if (!tokenStore.get()) return false;
  if (hasValidSession()) return true;
  emitSessionInvalid();
  throw mockError(401, "UNAUTHORIZED", "Sua sessão terminou. Entre de novo para continuar.");
}

/** Para ações que exigem sessão (US4–US6). */
export function requireSession(): void {
  if (!requireSessionIfToken()) {
    emitSessionInvalid();
    throw mockError(401, "UNAUTHORIZED", "Sua sessão terminou. Entre de novo para continuar.");
  }
}

export const auth: AuthApi = {
  async login(username, password, opts) {
    await delay(400, opts?.signal);
    const now = Date.now();
    if (lockedUntil > now) {
      throw mockError(429, "TOO_MANY_ATTEMPTS", "", { retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) });
    }
    if (username !== MOCK_USERNAME || password !== MOCK_PASSWORD) {
      failures += 1;
      if (failures >= MAX_FAILURES) {
        failures = 0;
        lockedUntil = now + LOCK_SECONDS * 1000;
        throw mockError(429, "TOO_MANY_ATTEMPTS", "", { retryAfterSeconds: LOCK_SECONDS });
      }
      throw mockError(401, "INVALID_CREDENTIALS", "Usuário ou senha inválidos.");
    }
    failures = 0;
    const seconds = sessionSeconds();
    return {
      access_token: `mock.${now + seconds * 1000}.${SIGNATURE}`,
      token_type: "bearer",
      expires_in: seconds,
    };
  },

  async me(opts) {
    await delay(undefined, opts?.signal);
    const exp = tokenExpiry(tokenStore.get());
    if (exp === null || exp <= Date.now()) {
      throw mockError(401, "UNAUTHORIZED", "Sua sessão terminou. Entre de novo para continuar.");
    }
    return { id: "00000000-0000-4000-8000-0000000000aa", username: MOCK_USERNAME, expires_at: new Date(exp).toISOString() };
  },
};
