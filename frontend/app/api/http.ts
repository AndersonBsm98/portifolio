/**
 * Cliente HTTP central (research.md §7). Único lugar do app que chama `fetch`.
 *
 * - Base: `import.meta.env.VITE_API_BASE_URL`.
 * - `Authorization: Bearer` só quando `auth: true` (token do `tokenStore`, em memória).
 * - Erros no envelope `{ error: { code, message, details } }` viram `ApiError`.
 * - 401 numa chamada `auth` dispara `session:invalid` em `sessionEvents`.
 * - Nunca registra token, senha nem corpo de `/auth/login`.
 */
import type { ApiErrorCode, ErrorDetail } from "./types";

/** Erro tipado da API (data-model §1.4). */
export class ApiError extends Error {
  readonly status: number;
  /** Código do contrato §6; `NETWORK_ERROR` quando a requisição nem chegou ao servidor. */
  readonly code: ApiErrorCode | "NETWORK_ERROR" | (string & {});
  readonly details: ErrorDetail[] | undefined;
  readonly requestId: string | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(init: {
    status: number;
    code: ApiErrorCode | "NETWORK_ERROR" | (string & {});
    message: string;
    details?: ErrorDetail[] | undefined;
    requestId?: string | undefined;
    retryAfterSeconds?: number | undefined;
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.requestId = init.requestId;
    this.retryAfterSeconds = init.retryAfterSeconds;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

/** `true` quando o erro é um cancelamento por `AbortController` (não é falha a exibir). */
export function isAbortError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: unknown }).name === "AbortError"
  );
}

/* ───────────── Token em memória (preenchido pela sessão na US3) ───────────── */

let currentToken: string | null = null;

export const tokenStore = {
  get(): string | null {
    return currentToken;
  },
  set(token: string | null): void {
    currentToken = token;
  },
  clear(): void {
    currentToken = null;
  },
};

/* ───────────── Evento de sessão inválida (FR-026) ───────────── */

export const SESSION_INVALID = "session:invalid";

/** Ouvido pelo `SessionProvider`: um 401 em chamada privada descarta a sessão. */
export const sessionEvents = new EventTarget();

export function emitSessionInvalid(): void {
  sessionEvents.dispatchEvent(new Event(SESSION_INVALID));
}

/* ───────────── Requisição ───────────── */

export function apiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
}

export interface RequestConfig {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal | undefined;
}

/** Converte `Retry-After` (segundos ou data HTTP) em segundos. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

interface ErrorEnvelope {
  error?: { code?: unknown; message?: unknown; details?: unknown };
}

function toDetails(value: unknown): ErrorDetail[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((d): d is { field?: unknown; issue?: unknown } => typeof d === "object" && d !== null)
    .map((d) => ({ field: String(d.field ?? ""), issue: String(d.issue ?? "") }));
}

/**
 * Monta o `ApiError` a partir do status, do corpo (texto) e dos cabeçalhos da resposta.
 * Compartilhado com o envio por XHR (T097), que não usa `fetch`.
 */
export function toApiError(
  status: number,
  bodyText: string,
  header: (name: string) => string | null,
): ApiError {
  let envelope: ErrorEnvelope | null = null;
  try {
    envelope = bodyText ? (JSON.parse(bodyText) as ErrorEnvelope) : null;
  } catch {
    envelope = null;
  }
  const e = envelope?.error;
  const code =
    typeof e?.code === "string" && e.code
      ? e.code
      : status === 401
        ? "UNAUTHORIZED"
        : status === 404
          ? "PROJECT_NOT_FOUND"
          : "INTERNAL_ERROR";
  return new ApiError({
    status,
    code,
    message: typeof e?.message === "string" ? e.message : "",
    details: toDetails(e?.details),
    requestId: header("X-Request-ID") ?? undefined,
    retryAfterSeconds: parseRetryAfter(header("Retry-After")),
  });
}

/**
 * Faz a requisição e devolve o JSON da resposta (ou `undefined` em 204).
 * Em erro, lança `ApiError`. Um cancelamento propaga o `AbortError` original.
 */
export async function request<T>(path: string, init: RequestConfig = {}): Promise<T> {
  const { method = "GET", body, auth = false, signal } = init;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json; charset=utf-8";
  if (auth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    // Falha de rede/CORS: sem detalhes técnicos para o usuário (lib/errors.ts).
    throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" });
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    const error = toApiError(response.status, text, (n) => response.headers.get(n));
    if (response.status === 401 && auth) emitSessionInvalid();
    throw error;
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
