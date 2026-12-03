/**
 * Ponto único de acesso à API para os componentes (contracts/api-consumption.md §1).
 *
 * `VITE_API_MODE` escolhe o adaptador: `http` (backend real) ou `mock` (em memória). O valor é
 * fixado no build; com `http`, o ramo do mock é eliminado e a importação dinâmica de `./mock`
 * não entra no bundle (verificado por scripts/check-tokens.mjs --dist).
 */
import { httpApi } from "./http/index";
import { mediaUrl, mockMediaUrl } from "./media";
import type { Api } from "./types";

export const API_MODE: "http" | "mock" = import.meta.env.VITE_API_MODE === "mock" ? "mock" : "http";

let mockPromise: Promise<Api> | null = null;

function adapter(): Promise<Api> {
  if (import.meta.env.VITE_API_MODE === "mock") {
    mockPromise ??= import("./mock/index").then((m) => m.mockApi);
    return mockPromise;
  }
  return Promise.resolve(httpApi);
}

/** Delegação assíncrona: cada função espera o adaptador e repassa os argumentos. */
function group<K extends Exclude<keyof Api, "media">>(key: K): Api[K] {
  return new Proxy({} as Api[K], {
    get(_target, fn: string | symbol) {
      if (typeof fn !== "string") return undefined;
      return (...args: unknown[]) =>
        adapter().then((a) => {
          const target = a[key] as unknown as Record<string, (...x: unknown[]) => unknown>;
          const f = target[fn];
          if (typeof f !== "function") throw new Error(`api: ${String(key)}.${fn} não existe.`);
          return f.apply(target, args);
        });
    },
  });
}

export const api: Api = {
  auth: group("auth"),
  projects: group("projects"),
  experiences: group("experiences"),
  certifications: group("certifications"),
  upload: group("upload"),
  narration: group("narration"),
  // Síncrona: usada direto em `src` de <video>/<audio>/<img>.
  media: {
    url: import.meta.env.VITE_API_MODE === "mock" ? mockMediaUrl : mediaUrl,
  },
};

export { ApiError, isAbortError, isApiError, sessionEvents, SESSION_INVALID, tokenStore } from "./http";
export type * from "./types";
export { isProjectPrivate } from "./types";
