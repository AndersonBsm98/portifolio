/**
 * Narração e áudio simulados (tasks.md T105), na ordem de checagens do contrato (rota 7):
 * existe → não publicado → vídeo pronto → texto vazio ou `overwrite` → limite diário → claim.
 *
 * Gatilhos de teste no `ai_context`: `#limite` → 429 `AI_DAILY_LIMIT`;
 * `#falha:TTS_UNAVAILABLE` → 503 ao pedir o áudio; `#falha:<JobError>` → ver jobs.ts.
 */
import type { NarrationApi, NarrationState } from "../types";
import { requireSession } from "./auth";
import { db, delay } from "./db";
import { mockError, notFound } from "./errors";
import { advanceJobs, audioScript, forcedFailure, narrationStartedAt, startJob } from "./jobs";

const DAILY_LIMIT = 20;
const DAY_KEY = "nocturne:mock-ai-day";

function countToday(): number {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = JSON.parse(window.localStorage.getItem(DAY_KEY) ?? "{}") as { day?: string; n?: number };
    return raw.day === today ? (raw.n ?? 0) : 0;
  } catch {
    return 0;
  }
}
function addToday(): void {
  try {
    const today = new Date().toISOString().slice(0, 10);
    window.localStorage.setItem(DAY_KEY, JSON.stringify({ day: today, n: countToday() + 1 }));
  } catch {
    // ignorado
  }
}

function busy(p: { upload_status: string; narration_status: string; audio_status: string }) {
  if (p.narration_status === "processing") return mockError(409, "NARRATION_IN_PROGRESS", "A apresentação já está sendo gerada.");
  if (p.upload_status === "uploading" || p.audio_status === "processing") return mockError(409, "JOB_IN_PROGRESS", "Há um processamento em andamento.");
  return null;
}

export const narration: NarrationApi = {
  async start(id, overwrite, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    advanceJobs();
    const p = db.find(id);
    if (!p) throw notFound();
    if (p.status === "published") throw mockError(409, "PROJECT_PUBLISHED", "Despublique o projeto para gerar uma nova apresentação.");
    if (p.upload_status !== "ready") throw mockError(422, "VIDEO_REQUIRED", "Envie o vídeo primeiro.");
    if (p.narration.text?.trim() && !overwrite) throw mockError(409, "NARRATION_EXISTS", "Já existe uma apresentação.");
    if (countToday() >= DAILY_LIMIT || (p.ai_context ?? "").includes("#limite")) {
      throw mockError(429, "AI_DAILY_LIMIT", "Limite diário de gerações atingido. Tente de novo amanhã.");
    }
    const conflict = busy(p);
    if (conflict) throw conflict;
    addToday();
    startJob(id, "narration", forcedFailure(p, "narration"));
    db.save({ ...p, narration_status: "processing", narration_error: null, updated_at: new Date().toISOString() });
    return { project_id: id, job: "narration", status: "processing", status_url: `/projects/${id}/narration` };
  },

  async state(id, opts) {
    await delay(120, opts?.signal);
    requireSession();
    advanceJobs();
    const p = db.find(id);
    if (!p) throw notFound();
    const state: NarrationState = {
      project_id: id,
      narration_status: p.narration_status,
      narration_error: p.narration_error,
      narration_started_at: p.narration_status === "processing" ? narrationStartedAt(id) : null,
      narration_generated_at: p.narration_generated_at,
      prompt_version: "v1",
      text: p.narration.text,
      audio_status: p.audio_status,
      audio_error: p.audio_error,
      audio_url: p.audio_status === "completed" ? p.narration.audio_url : null,
    };
    return state;
  },

  async startAudio(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    advanceJobs();
    const p = db.find(id);
    if (!p) throw notFound();
    if (!audioScript(p.narration.text ?? "")) {
      throw mockError(422, "NARRATION_TEXT_REQUIRED", "Gere ou escreva a apresentação antes do áudio.");
    }
    if (countToday() >= DAILY_LIMIT) throw mockError(429, "AI_DAILY_LIMIT", "Limite diário de gerações atingido. Tente de novo amanhã.");
    const conflict = busy(p);
    if (conflict) throw conflict;
    if ((p.ai_context ?? "").includes("#falha:TTS_UNAVAILABLE")) {
      throw mockError(503, "TTS_UNAVAILABLE", "A geração de voz está indisponível agora.");
    }
    startJob(id, "audio", forcedFailure(p, "audio"));
    db.save({ ...p, audio_status: "processing", audio_error: null, updated_at: new Date().toISOString() });
    return { project_id: id, job: "audio", status: "processing", status_url: `/projects/${id}/narration` };
  },
};
