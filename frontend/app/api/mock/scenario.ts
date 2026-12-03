/**
 * Cenários do mock para testes e demonstração (só no modo mock; eliminado do build de produção).
 *
 * `?mock=<cenário>` na URL escolhe o cenário e fica guardado na aba (sessionStorage) para valer
 * nas navegações seguintes. `?mock=padrao` volta ao normal.
 *  - `padrao`: dados iniciais completos;
 *  - `vazio`: nenhum projeto publicado;
 *  - `poucos`: só os 2 publicados mais recentes;
 *  - `erro`: `listPublished` e `get` falham como erro de rede.
 */
export type MockScenario = "padrao" | "vazio" | "poucos" | "erro";

const KEY = "nocturne:mock-scenario";
const VALID: readonly MockScenario[] = ["padrao", "vazio", "poucos", "erro"];

function isScenario(v: string | null): v is MockScenario {
  return v !== null && (VALID as readonly string[]).includes(v);
}

/** Cenário pedido explicitamente na URL (`?mock=`), ou `null`. */
export function scenarioFromUrl(): MockScenario | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("mock");
  return isScenario(v) ? v : null;
}

export function readScenario(): MockScenario {
  if (typeof window === "undefined") return "padrao";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("mock");
    if (isScenario(fromUrl)) {
      window.sessionStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    const stored = window.sessionStorage.getItem(KEY);
    return isScenario(stored) ? stored : "padrao";
  } catch {
    return "padrao";
  }
}
