/**
 * Envio simulado (research §11; tasks.md T098): progresso por eventos de tempo (~6 s para 100%),
 * `upload_status = uploading` durante o envio e recusas por regra:
 *  - nome com `codec`   → 422 `VIDEO_INVALID` com `details: [{ field: "file", issue: "codec" }]`;
 *  - nome com `invalid` → 422 `VIDEO_INVALID`;
 *  - nome com `longo`   → 422 `VIDEO_TOO_LONG`;
 *  - extensão diferente de `.mp4` → 415 `UNSUPPORTED_MEDIA`;
 *  - tamanho acima do limite → 413 `VIDEO_TOO_LARGE`.
 * Cancelar restaura o estado anterior. Enquanto envia, a aba renova um sinal de vida
 * (`uploadHeartbeat`): se ela for fechada no meio, o envio "cai" e o projeto volta ao estado
 * anterior (db.ts), como um backend que perde a conexão.
 */
import type { ProjectPrivate, UploadApi } from "../types";
import { requireSession } from "./auth";
import { clearUploadHeartbeat, db, uploadHeartbeat } from "./db";
import { mockError, notFound } from "./errors";
import { signedMedia } from "./seed";

const MAX_MB = Number(import.meta.env.VITE_MAX_VIDEO_SIZE_MB) || 500;
const UPLOAD_MS = 6000;
const FINALIZE_MS = 900;
const TICK_MS = 150;

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      window.clearTimeout(t);
      reject(new DOMException("O envio foi cancelado.", "AbortError"));
    };
    if (signal?.aborted) return abort();
    const t = window.setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

/** Falha: volta a `ready` se havia vídeo válido, senão `failed` (contrato rota 6). */
function failState(before: ProjectPrivate): ProjectPrivate {
  return { ...before, upload_status: before.video_url ? "ready" : "failed", updated_at: new Date().toISOString() };
}

export const upload: UploadApi = {
  async video(id, file, opts = {}) {
    const { onProgress, signal } = opts;
    requireSession();
    const before = db.find(id);
    if (!before) throw notFound();
    if (before.upload_status === "uploading") throw mockError(409, "UPLOAD_IN_PROGRESS", "Há um envio de vídeo em andamento neste projeto.");
    if (before.narration_status === "processing" || before.audio_status === "processing") {
      throw mockError(409, "JOB_IN_PROGRESS", "Há um processamento em andamento.");
    }
    // Pré-checagem do backend antes de ler o corpo.
    if (!/\.mp4$/i.test(file.name)) throw mockError(415, "UNSUPPORTED_MEDIA", "Envie um arquivo MP4.");
    if (file.size > MAX_MB * 1024 * 1024) throw mockError(413, "VIDEO_TOO_LARGE", `O vídeo passa de ${MAX_MB} MB.`);

    db.save({ ...before, upload_status: "uploading" });
    uploadHeartbeat(id);
    const total = Math.max(file.size, 1);
    const steps = Math.ceil(UPLOAD_MS / TICK_MS);
    try {
      for (let i = 1; i <= steps; i++) {
        await wait(TICK_MS, signal);
        uploadHeartbeat(id);
        const loaded = Math.round((total * i) / steps);
        onProgress?.({ phase: "uploading", loaded, total, percent: Math.floor((loaded / total) * 100) });
      }
      onProgress?.({ phase: "finalizing", loaded: total, total, percent: 100 });
      uploadHeartbeat(id);
      await wait(FINALIZE_MS, signal);
    } catch (err) {
      // Cancelado: o estado anterior volta.
      clearUploadHeartbeat(id);
      db.save(before);
      throw err;
    }
    clearUploadHeartbeat(id);

    const name = file.name.toLowerCase();
    if (name.includes("codec")) {
      db.save(failState(before));
      throw mockError(422, "VIDEO_INVALID", "O vídeo precisa estar em H.264.", { details: [{ field: "file", issue: "codec" }] });
    }
    if (name.includes("invalid")) {
      db.save(failState(before));
      throw mockError(422, "VIDEO_INVALID", "Não foi possível ler o vídeo.");
    }
    if (name.includes("longo")) {
      db.save(failState(before));
      throw mockError(422, "VIDEO_TOO_LONG", "O vídeo passa de 10 minutos.");
    }

    const m = before.status === "published"
      ? { video_url: `/media/projects/${id}/video?v=${Date.now()}`, thumbnail_url: `/media/projects/${id}/thumbnail?v=${Date.now()}` }
      : signedMedia(id);
    const saved: ProjectPrivate = {
      ...before,
      upload_status: "ready",
      video_url: m.video_url,
      thumbnail_url: m.thumbnail_url,
      duration_seconds: 42,
      video: { url: m.video_url, size_bytes: file.size, original_filename: file.name },
      updated_at: new Date().toISOString(),
    };
    return db.save(saved);
  },
};
