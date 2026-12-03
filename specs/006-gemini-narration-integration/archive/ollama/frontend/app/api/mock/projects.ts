/** Projetos no mock: mesmas assinaturas, regras (D-13) e códigos do adaptador real. */
import { isOpenPoints, splitSections } from "@/features/narration/sections";
import {
  validateAiContext,
  validateDescription,
  validateNarrationText,
  validateTechnicalSpec,
  validateTechnologies,
  validateTitle,
} from "@/lib/validation";
import { PROJECT_ICONS } from "@/components/ui/Icon";
import { ApiError } from "../http";
import type { ErrorDetail, ProjectCreate, ProjectPrivate, ProjectsApi, ProjectUpdate } from "../types";
import { requireSession, requireSessionIfToken } from "./auth";
import { db, delay, toPublic } from "./db";
import { mockError, notFound } from "./errors";
import { advanceJobs } from "./jobs";
import { publicMedia, signedMedia } from "./seed";

/** Cenário `erro`: leituras falham como queda de rede. */
function failIfScenarioError(): void {
  if (db.scenario === "erro") throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" });
}

const byPublishedDesc = (a: { published_at: string | null }, b: { published_at: string | null }): number =>
  (b.published_at ?? "").localeCompare(a.published_at ?? "");
const byUpdatedDesc = (a: ProjectPrivate, b: ProjectPrivate): number => b.updated_at.localeCompare(a.updated_at);

const nowIso = () => new Date().toISOString();

function findOr404(id: string): ProjectPrivate {
  const p = db.find(id);
  if (!p) throw notFound();
  return p;
}

function busyError(p: ProjectPrivate): ApiError | null {
  if (p.upload_status === "uploading") return mockError(409, "UPLOAD_IN_PROGRESS", "Há um envio de vídeo em andamento neste projeto.");
  if (p.narration_status === "processing") return mockError(409, "JOB_IN_PROGRESS", "A apresentação está sendo gerada.");
  if (p.audio_status === "processing") return mockError(409, "JOB_IN_PROGRESS", "O áudio está sendo gerado.");
  return null;
}

const ALLOWED_FIELDS = new Set(["title", "description", "technologies", "icon", "ai_context", "technical_spec", "narration_text"]);

/** Validação D-13 do que foi enviado → 422 `VALIDATION_ERROR` com `details` por campo. */
function validateInput(input: ProjectCreate | ProjectUpdate, { create }: { create: boolean }): void {
  const details: ErrorDetail[] = [];
  const add = (field: string, issue: string | null) => issue && details.push({ field, issue });
  for (const k of Object.keys(input)) if (!ALLOWED_FIELDS.has(k) || (create && k === "narration_text")) add(k, "campo não permitido");
  if (create || input.title !== undefined) add("title", validateTitle(input.title ?? ""));
  if (input.description !== undefined) add("description", validateDescription(input.description));
  if (input.technologies !== undefined) add("technologies", validateTechnologies(input.technologies));
  if (input.icon !== undefined && !(PROJECT_ICONS as readonly string[]).includes(input.icon)) add("icon", "ícone fora da lista permitida");
  if (input.ai_context != null) add("ai_context", validateAiContext(input.ai_context));
  if (input.technical_spec != null) add("technical_spec", validateTechnicalSpec(input.technical_spec));
  if ("narration_text" in input && input.narration_text != null) add("narration_text", validateNarrationText(input.narration_text));
  if (details.length) throw mockError(422, "VALIDATION_ERROR", "Alguns campos são inválidos.", { details });
}

/** Mesma regra do backend: "Pontos a confirmar" com alguma linha que não seja "nenhum ponto pendente". */
function hasOpenPoints(text: string | null): boolean {
  const section = splitSections(text ?? "").find(isOpenPoints);
  if (!section) return false;
  return section.markdown
    .split("\n")
    .slice(1)
    .map((l) => l.replace(/^[\s\-*+]+/, "").trim())
    .some((l) => l && !l.toLowerCase().startsWith("nenhum ponto pendente"));
}

/** Publicado usa URLs públicas (`?v=`); rascunho, URLs assinadas (contrato §2.2). */
function withMediaFor(p: ProjectPrivate, status: ProjectPrivate["status"]): ProjectPrivate {
  if (!p.video_url) return p;
  const m = status === "published" ? publicMedia(p.id) : signedMedia(p.id);
  return {
    ...p,
    video_url: m.video_url,
    thumbnail_url: p.thumbnail_url ? m.thumbnail_url : null,
    video: p.video ? { ...p.video, url: m.video_url } : null,
    narration: { ...p.narration, audio_url: p.narration.audio_url ? m.audio_url : null },
  };
}

export const projects: ProjectsApi = {
  /** Só `published`, por `published_at DESC` (contrato rota 2). */
  async listPublished(opts) {
    await delay(undefined, opts?.signal);
    failIfScenarioError();
    advanceJobs();
    return db.all().filter((p) => p.status === "published").sort(byPublishedDesc).map(toPublic);
  },

  /** Privado com sessão; sem token, rascunho e inexistente respondem 404 (contrato rota 4). */
  async get(id, opts) {
    await delay(undefined, opts?.signal);
    failIfScenarioError();
    advanceJobs();
    const p = db.find(id);
    // Com token válido: privado. Token expirado: emite `session:invalid` e repete sem token,
    // como o adaptador real (contracts/api-consumption.md §2).
    let privateView = false;
    if (opts?.auth) {
      try {
        privateView = requireSessionIfToken();
      } catch {
        privateView = false;
      }
    }
    if (privateView) {
      if (!p) throw notFound();
      return p;
    }
    if (!p || p.status !== "published") throw notFound();
    return toPublic(p);
  },

  /** Só rascunhos, `updated_at DESC` (rota 3). */
  async listDrafts(opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    failIfScenarioError();
    advanceJobs();
    return db.all().filter((p) => p.status === "draft").sort(byUpdatedDesc);
  },

  async create(input, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    validateInput(input, { create: true });
    const now = nowIso();
    const project: ProjectPrivate = {
      id: crypto.randomUUID(),
      icon: input.icon ?? "layers",
      title: input.title.trim(),
      description: input.description ?? "",
      technologies: (input.technologies ?? []).map((t) => t.trim()),
      technical_spec: input.technical_spec ?? null,
      duration_seconds: null,
      video_url: null,
      thumbnail_url: null,
      narration: { text: null, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "empty",
      ai_context: input.ai_context ?? null,
      video: null,
      narration_status: "pending",
      narration_error: null,
      narration_generated_at: null,
      audio_status: "none",
      audio_error: null,
      created_at: now,
      updated_at: now,
    };
    return db.save(project);
  },

  async update(id, patch, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const p = findOr404(id);
    validateInput(patch, { create: false });
    if (patch.narration_text !== undefined && p.narration_status === "processing") {
      throw mockError(409, "NARRATION_IN_PROGRESS", "A apresentação está sendo gerada.");
    }
    const next: ProjectPrivate = { ...p, updated_at: nowIso() };
    if (patch.title !== undefined) next.title = patch.title.trim();
    if (patch.description !== undefined) next.description = patch.description;
    if (patch.technologies !== undefined) next.technologies = patch.technologies.map((t) => t.trim());
    if (patch.icon !== undefined) next.icon = patch.icon;
    if (patch.ai_context !== undefined) next.ai_context = patch.ai_context;
    if (patch.technical_spec !== undefined) next.technical_spec = patch.technical_spec;
    if (patch.narration_text !== undefined && patch.narration_text !== p.narration.text) {
      next.narration = { text: patch.narration_text, audio_url: p.narration.audio_url };
      // Texto novo deixa o áudio anterior desatualizado (contrato §2.3).
      if (p.audio_status === "completed") next.audio_status = "outdated";
    }
    return db.save(next);
  },

  async publish(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const p = findOr404(id);
    if (p.status === "published") throw mockError(409, "ALREADY_PUBLISHED", "O projeto já está publicado.");
    const busy = busyError(p);
    if (busy) throw mockError(409, "JOB_IN_PROGRESS", busy.message);
    const details: ErrorDetail[] = [];
    if (validateTitle(p.title)) details.push({ field: "title", issue: "precisa ter de 3 a 80 caracteres" });
    if (validateDescription(p.description, { forPublish: true })) details.push({ field: "description", issue: "precisa ter de 1 a 280 caracteres" });
    if (validateTechnologies(p.technologies, { forPublish: true })) details.push({ field: "technologies", issue: "informe de 1 a 8 tecnologias" });
    if (!(PROJECT_ICONS as readonly string[]).includes(p.icon)) details.push({ field: "icon", issue: "ícone fora da lista permitida" });
    if (p.upload_status !== "ready" || !p.video_url) details.push({ field: "video", issue: "envie um vídeo válido antes de publicar" });
    if (!p.narration.text?.trim()) details.push({ field: "narration_text", issue: "gere ou escreva a apresentação técnica" });
    if (details.length) throw mockError(422, "PUBLISH_VALIDATION_FAILED", "O projeto ainda não pode ser publicado.", { details });
    const now = nowIso();
    const saved = db.save(withMediaFor({ ...p, status: "published", published_at: now, updated_at: now }, "published"));
    return hasOpenPoints(saved.narration.text) ? { ...saved, warnings: ["NARRATION_HAS_OPEN_POINTS"] } : saved;
  },

  async unpublish(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const p = findOr404(id);
    if (p.status !== "published") return p;
    return db.save(withMediaFor({ ...p, status: "draft", published_at: null, updated_at: nowIso() }, "draft"));
  },

  async remove(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const p = findOr404(id);
    const busy = busyError(p);
    if (busy) throw busy.code === "UPLOAD_IN_PROGRESS" ? busy : mockError(409, "JOB_IN_PROGRESS", busy.message);
    db.delete(id);
  },
};
