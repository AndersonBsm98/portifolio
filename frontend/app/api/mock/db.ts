/**
 * Banco do mock (research.md §11). Fica em memória e é espelhado no `localStorage` do navegador,
 * como um backend compartilhado: outra aba (por exemplo, a visão de visitante) vê as mesmas
 * mudanças e recarregar não as perde. `?mock=<cenário>` na URL reinicia os dados do cenário, e uma
 * mudança no código do seed invalida o que estava salvo.
 */
import type { ProjectPrivate, ProjectPublic } from "../types";
import { asMock } from "./docs";
import { readScenario, scenarioFromUrl, type MockScenario } from "./scenario";
import { createSeed, SEED_SOURCE } from "./seed";

interface MockState {
  source: string;
  version: string;
  scenario: MockScenario;
  projects: Map<string, ProjectPrivate>;
}

const state: MockState = { source: "", version: "", scenario: "padrao", projects: new Map() };

/** Aplica o cenário aos dados iniciais (scenario.ts). */
function applyScenario(seed: ProjectPrivate[], scenario: MockScenario): ProjectPrivate[] {
  if (scenario === "vazio") return seed.filter((p) => p.status !== "published");
  if (scenario === "poucos") {
    const keep = new Set(
      seed
        .filter((p) => p.status === "published")
        .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
        .slice(0, 2)
        .map((p) => p.id),
    );
    return seed.filter((p) => p.status !== "published" || keep.has(p.id));
  }
  return seed;
}

/** Hash curto (djb2) do seed: muda quando o código do seed muda. */
function seedVersion(seed: ProjectPrivate[]): string {
  const text = JSON.stringify(seed);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const storageKey = (scenario: MockScenario) => `nocturne:mock-db:${scenario}`;

function persist(): void {
  try {
    const payload = { v: state.version, projects: [...state.projects.values()] };
    window.localStorage.setItem(storageKey(state.scenario), JSON.stringify(payload));
  } catch {
    // Sem armazenamento: o mock vale só em memória.
  }
}

function load(scenario: MockScenario, version: string): ProjectPrivate[] | null {
  try {
    const raw = window.localStorage.getItem(storageKey(scenario));
    if (!raw) return null;
    const data = JSON.parse(raw) as { v?: string; projects?: ProjectPrivate[] };
    return data.v === version && Array.isArray(data.projects) ? data.projects : null;
  } catch {
    return null;
  }
}

/** Reinicia o banco com os dados iniciais (também usado pelos testes). */
export function resetDb(seed?: ProjectPrivate[], scenario: MockScenario = readScenario()): void {
  const initial = seed ?? applyScenario(createSeed(), scenario);
  state.source = SEED_SOURCE;
  state.scenario = scenario;
  state.version = seedVersion(initial);
  state.projects = new Map(initial.map((p) => [p.id, structuredClone(p)]));
  persist();
}

/** Início: dados salvos do cenário, salvo quando a URL pede `?mock=` (recomeça do seed). */
function init(): void {
  const scenario = readScenario();
  const initial = applyScenario(createSeed(), scenario);
  const version = seedVersion(initial);
  const saved = scenarioFromUrl() ? null : typeof window === "undefined" ? null : load(scenario, version);
  if (!saved) {
    resetDb(initial, scenario);
    return;
  }
  state.source = SEED_SOURCE;
  state.scenario = scenario;
  state.version = version;
  state.projects = new Map(saved.map((p) => [p.id, p]));
}

init();

/* ── Sinal de vida dos envios simulados (mock/upload.ts) ── */
const HEARTBEAT_PREFIX = "nocturne:mock-upload:";
const HEARTBEAT_STALE_MS = 5000;

export function uploadHeartbeat(id: string): void {
  try {
    window.localStorage.setItem(HEARTBEAT_PREFIX + id, String(Date.now()));
  } catch {
    // ignorado
  }
}

export function clearUploadHeartbeat(id: string): void {
  try {
    window.localStorage.removeItem(HEARTBEAT_PREFIX + id);
  } catch {
    // ignorado
  }
}

/** Envio sem sinal de vida (aba fechada no meio): volta a `ready` com vídeo anterior, senão `failed`. */
function healStaleUploads(): void {
  let changed = false;
  for (const p of state.projects.values()) {
    if (p.upload_status !== "uploading") continue;
    const beat = Number(window.localStorage.getItem(HEARTBEAT_PREFIX + p.id) ?? 0);
    if (Date.now() - beat < HEARTBEAT_STALE_MS) continue;
    state.projects.set(p.id, { ...p, upload_status: p.video_url ? "ready" : "failed" });
    window.localStorage.removeItem(HEARTBEAT_PREFIX + p.id);
    changed = true;
  }
  if (changed) persist();
}

/** Relê o que outra aba salvou (mesmo cenário e versão do seed). */
function sync(): void {
  if (typeof window === "undefined") return;
  const saved = load(state.scenario, state.version);
  if (saved) state.projects = new Map(saved.map((p) => [p.id, p]));
  try {
    healStaleUploads();
  } catch {
    // sem armazenamento: nada a curar
  }
}

export const db = {
  /** Origem dos dados (marca procurada por scripts/check-tokens.mjs --dist). */
  get source(): string {
    return state.source;
  },
  /** Cenário ativo (`erro` faz as leituras falharem como erro de rede). */
  get scenario(): MockScenario {
    return state.scenario;
  },
  all(): ProjectPrivate[] {
    sync();
    return [...state.projects.values()].map((p) => structuredClone(p));
  },
  find(id: string): ProjectPrivate | undefined {
    sync();
    const p = state.projects.get(id);
    return p ? structuredClone(p) : undefined;
  },
  save(project: ProjectPrivate): ProjectPrivate {
    state.projects.set(project.id, structuredClone(project));
    persist();
    return structuredClone(project);
  },
  delete(id: string): boolean {
    const removed = state.projects.delete(id);
    persist();
    return removed;
  },
};

/** Narração pública: só a APROVADA (feature 006) ou o Markdown antigo; nunca o rascunho. */
function publicNarration(p: ProjectPrivate): ProjectPublic["narration"] {
  const approved = asMock(p).narration_approved;
  if (approved) {
    return {
      text: p.narration.text,
      audio_url: null,
      segments: approved.segments.map((s) => ({ ...s })),
      format: "segments",
    };
  }
  if (!p.narration.text) return null;
  return {
    text: p.narration.text,
    audio_url: p.audio_status === "completed" ? p.narration.audio_url : null,
    segments: null,
    format: "markdown",
  };
}

/** Visão pública (contrato §2.1): nenhum estado interno; `narration` é `null` sem texto. */
export function toPublic(p: ProjectPrivate): ProjectPublic {
  return {
    id: p.id,
    icon: p.icon,
    title: p.title,
    description: p.description,
    technologies: [...p.technologies],
    technical_spec: p.technical_spec,
    duration_seconds: p.duration_seconds,
    video_url: p.video_url,
    thumbnail_url: p.thumbnail_url,
    narration: publicNarration(p),
    published_at: p.published_at,
  };
}

/** Latência simulada (ms) para que os estados de carregamento apareçam. */
export const MOCK_LATENCY_MS = 250;

/** Espera `ms`, rejeitando com `AbortError` se o sinal for abortado. */
export function delay(ms: number = MOCK_LATENCY_MS, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = () => {
      if (timer !== undefined) clearTimeout(timer);
      reject(new DOMException("A requisição foi cancelada.", "AbortError"));
    };
    if (signal?.aborted) {
      abort();
      return;
    }
    timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}
