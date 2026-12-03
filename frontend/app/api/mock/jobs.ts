/**
 * Jobs simulados de narração e áudio (tasks.md T105). Cada job guarda início, duração e resultado
 * e é "avançado" a cada leitura pelo relógio (`Date.now()`): sobrevive a recarregar a página e
 * responde ao relógio falso do Playwright.
 *
 * Falhas forçadas pelo direcionamento técnico (`ai_context`):
 *  - `#falha:<JobError>` (qualquer motivo de narração, inclusive os do Gemini da feature 006,
 *    como `QUOTA_EXHAUSTED` ou `TIMESTAMPS_INCONSISTENT`) → a geração termina em `failed`;
 *
 * Feature 006: a geração bem-sucedida grava só o RASCUNHO (`narration_draft`), nunca a narração
 * aprovada nem o texto público; durante o job, a etapa avança a cada `STAGE_MS`.
 *  - `#falha:TTS_FAILED` → o áudio termina em `failed`.
 */
import { splitSections } from "@/features/narration/sections";
import { JOB_ERRORS, type JobError, type NarrationStage, type ProjectPrivate } from "../types";
import { db } from "./db";
import { asMock, sampleDocument, type MockProject } from "./docs";
import { publicMedia, signedMedia } from "./seed";

export const STAGES: readonly NarrationStage[] = [
  "validating_video",
  "uploading",
  "processing_remote",
  "generating",
  "validating_response",
  "saving",
];
/** ~1,3 s por etapa no relógio do mock. */
export const STAGE_MS = 1300;
export const NARRATION_MS = STAGE_MS * STAGES.length;
export const AUDIO_MS = 5000;
/** Watchdog do contrato (AI_JOB_TIMEOUT_SECONDS). */
const WATCHDOG_MS = 1200 * 1000;
const KEY = "nocturne:mock-jobs";

export interface MockJob {
  kind: "narration" | "audio";
  startedAt: number;
  durationMs: number;
  /** `null` = sucesso. */
  failure: JobError | null;
}

type JobMap = Record<string, Partial<Record<MockJob["kind"], MockJob>>>;

function read(): JobMap {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as JobMap;
  } catch {
    return {};
  }
}
function write(map: JobMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // ignorado
  }
}

export function getJob(id: string, kind: MockJob["kind"]): MockJob | undefined {
  return read()[id]?.[kind];
}

export function startJob(id: string, kind: MockJob["kind"], failure: JobError | null): MockJob {
  const map = read();
  const job: MockJob = { kind, startedAt: Date.now(), durationMs: kind === "narration" ? NARRATION_MS : AUDIO_MS, failure };
  map[id] = { ...map[id], [kind]: job };
  write(map);
  return job;
}

function endJob(id: string, kind: MockJob["kind"]): void {
  const map = read();
  if (map[id]) {
    delete map[id][kind];
    write(map);
  }
}

/** Motivo de falha forçado pelo `ai_context` (`#falha:CODIGO`). */
export function forcedFailure(p: ProjectPrivate, kind: MockJob["kind"]): JobError | null {
  const m = /#falha:([A-Z_]+)/.exec(p.ai_context ?? "");
  const code = m?.[1] as JobError | undefined;
  if (!code) return null;
  if (kind === "narration") return JOB_ERRORS.includes(code) && code !== "TTS_FAILED" ? code : null;
  return code === "TTS_FAILED" ? "TTS_FAILED" : null;
}

function mediaFor(p: ProjectPrivate) {
  return p.status === "published" ? publicMedia(p.id) : signedMedia(p.id);
}

/** Avança um projeto: conclui ou falha jobs vencidos. Devolve o projeto atualizado. */
function advance(p: ProjectPrivate): ProjectPrivate {
  let next = p;
  const now = Date.now();

  if (next.narration_status === "processing") {
    let job = getJob(p.id, "narration");
    // Projeto do seed já em geração, sem job registrado: fica "preso" até o watchdog.
    if (!job) {
      job = { kind: "narration", startedAt: now, durationMs: WATCHDOG_MS + 1, failure: "TIMEOUT" };
      const map = read();
      map[p.id] = { ...map[p.id], narration: job };
      write(map);
    }
    if (now - job.startedAt >= Math.min(job.durationMs, WATCHDOG_MS)) {
      endJob(p.id, "narration");
      const failure = now - job.startedAt >= WATCHDOG_MS ? "TIMEOUT" : job.failure;
      if (failure) {
        // Falha não apaga o texto anterior (contrato rota 7).
        next = { ...next, narration_status: "failed", narration_error: failure };
      } else {
        // Feature 006: só o rascunho muda; a aprovada e o texto público ficam como estão.
        const generatedAt = new Date(job.startedAt + job.durationMs).toISOString();
        const done: MockProject = {
          ...asMock(next),
          narration_status: "completed",
          narration_error: null,
          narration_generated_at: generatedAt,
          narration_draft: sampleDocument(next, generatedAt),
          narration_draft_updated_at: generatedAt,
          narration_model: "gemini-3.5-flash-lite",
        };
        next = done;
      }
    }
  }

  if (next.audio_status === "processing") {
    const job = getJob(p.id, "audio");
    if (!job || now - job.startedAt >= job.durationMs) {
      endJob(p.id, "audio");
      next = job?.failure
        ? { ...next, audio_status: "failed", audio_error: job.failure }
        : { ...next, audio_status: "completed", audio_error: null, narration: { ...next.narration, audio_url: mediaFor(next).audio_url } };
    }
  }

  return next === p ? p : db.save({ ...next, updated_at: new Date().toISOString() });
}

/** Avança todos os projetos com algo em `processing`. */
export function advanceJobs(): void {
  for (const p of db.all()) {
    if (p.narration_status === "processing" || p.audio_status === "processing") advance(p);
  }
}

/** Etapa atual do job de narração (para `narration_stage`); `null` sem job. */
export function narrationStage(id: string): NarrationStage | null {
  const job = getJob(id, "narration");
  if (!job) return null;
  const index = Math.floor((Date.now() - job.startedAt) / STAGE_MS);
  return STAGES[Math.min(Math.max(index, 0), STAGES.length - 1)] ?? null;
}

/** Início do job de narração atual (para `narration_started_at`). */
export function narrationStartedAt(id: string): string | null {
  const job = getJob(id, "narration");
  return job ? new Date(job.startedAt).toISOString() : null;
}

/** Texto sem Markdown e sem "Pontos a confirmar" — o que o áudio leria (contrato rota 9). */
export function audioScript(text: string): string {
  return splitSections(text)
    .filter((s) => s.heading === null || !/pontos a confirmar/i.test(s.heading))
    .map((s) => s.markdown)
    .join("")
    .trim();
}
