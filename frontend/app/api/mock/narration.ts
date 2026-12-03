/**
 * Narração e áudio simulados (tasks.md T105; feature 006, T023), na ordem de checagens do contrato
 * (narration-api §1): existe → configuração → vídeo pronto → rascunho sem `overwrite` → limite diário → claim.
 * Projeto publicado PODE gerar: a geração só escreve o rascunho.
 *
 * Gatilhos de teste no `ai_context`: `#limite` → 429 `AI_DAILY_LIMIT`; `#nao-configurado` → 503
 * `AI_NOT_CONFIGURED`; `#falha:TTS_UNAVAILABLE` → 503 ao pedir o áudio; `#falha:<JobError>` → ver jobs.ts.
 */
import type { NarrationApi, NarrationState, ProjectPrivate } from "../types";
import { requireSession } from "./auth";
import { db, delay } from "./db";
import { asMock, assembleText, editedDocument, MOCK_MODEL, validateEdit, type MockProject } from "./docs";
import { mockError, notFound } from "./errors";
import { advanceJobs, audioScript, forcedFailure, narrationStage, narrationStartedAt, startJob } from "./jobs";
import { jobErrorMessage } from "@/lib/errors";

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
    if ((p.ai_context ?? "").includes("#nao-configurado")) {
      throw mockError(503, "AI_NOT_CONFIGURED", "A narração por IA não está configurada no servidor.", {
        details: [{ field: "config", issue: "key" }],
      });
    }
    if (p.upload_status !== "ready") throw mockError(422, "VIDEO_REQUIRED", "Envie o vídeo primeiro.");
    if (asMock(p).narration_draft && !overwrite) {
      throw mockError(409, "NARRATION_EXISTS", "Já existe uma narração em revisão. Gerar de novo a substitui.");
    }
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
    return toState(p);
  },

  async saveDraft(id, segments, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    advanceJobs();
    const p = db.find(id);
    if (!p) throw notFound();
    const m = asMock(p);
    const base = m.narration_draft ?? m.narration_approved;
    if (!base) throw mockError(422, "NARRATION_DRAFT_REQUIRED", "Não há narração para editar ou aprovar. Gere uma narração primeiro.");
    const { count, details } = validateEdit(base, segments);
    if (count) {
      throw mockError(422, "NARRATION_SEGMENT_COUNT", "A edição não pode criar nem excluir segmentos. Para mudar a estrutura, gere de novo.", { details });
    }
    if (details.length) throw mockError(422, "VALIDATION_ERROR", "Alguns trechos precisam de ajuste.", { details });
    const now = new Date().toISOString();
    const updated: MockProject = { ...m, narration_draft: editedDocument(base, segments), narration_draft_updated_at: now, updated_at: now };
    const saved = db.save(updated);
    return toState(saved);
  },

  async approve(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    advanceJobs();
    const p = db.find(id);
    if (!p) throw notFound();
    const m = asMock(p);
    if (!m.narration_draft) throw mockError(422, "NARRATION_DRAFT_REQUIRED", "Não há narração para editar ou aprovar. Gere uma narração primeiro.");
    if (p.narration_status === "processing") throw mockError(409, "NARRATION_IN_PROGRESS", "A narração já está sendo gerada.");
    const now = new Date().toISOString();
    const approved = structuredClone(m.narration_draft);
    const updated: MockProject = {
      ...m,
      narration_approved: approved,
      narration_approved_at: now,
      narration: { text: assembleText(approved), audio_url: null },
      audio_status: "none",
      audio_error: null,
      updated_at: now,
    };
    const saved = db.save(updated);
    return toState(saved);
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

function toState(p: ProjectPrivate): NarrationState {
  const m = asMock(p);
  const processing = p.narration_status === "processing";
  return {
    project_id: p.id,
    narration_status: p.narration_status,
    narration_error: p.narration_error,
    narration_error_message: p.narration_error ? jobErrorMessage(p.narration_error) : null,
    narration_stage: processing ? narrationStage(p.id) : null,
    narration_started_at: processing ? narrationStartedAt(p.id) : null,
    narration_generated_at: p.narration_generated_at,
    prompt_version: m.narration_draft || m.narration_approved ? "gemini-v1" : "v1",
    model: m.narration_model ?? (m.narration_draft ? MOCK_MODEL : null),
    metrics: m.narration_draft ? { elapsed_ms: 7800, input_tokens: 12544, output_tokens: 812 } : null,
    draft: m.narration_draft ?? null,
    draft_updated_at: m.narration_draft_updated_at ?? null,
    approved: m.narration_approved ?? null,
    approved_at: m.narration_approved_at ?? null,
    text: p.narration.text,
    audio_status: p.audio_status,
    audio_error: p.audio_error,
    audio_url: p.audio_status === "completed" ? p.narration.audio_url : null,
  };
}
