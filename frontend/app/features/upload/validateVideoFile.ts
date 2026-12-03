/**
 * Validação do vídeo no navegador antes do envio (FR-038; research §8). Codec e integridade ficam
 * com o backend, que é a validação definitiva.
 */

const envMb = Number(import.meta.env.VITE_MAX_VIDEO_SIZE_MB);
const envSeconds = Number(import.meta.env.VITE_MAX_VIDEO_DURATION_SECONDS);
export const MAX_VIDEO_MB = Number.isFinite(envMb) && envMb > 0 ? envMb : 500;
export const MAX_VIDEO_SECONDS = Number.isFinite(envSeconds) && envSeconds > 0 ? envSeconds : 600;
export const MAX_VIDEO_MINUTES = Math.round(MAX_VIDEO_SECONDS / 60);

/** Tempo máximo para ler os metadados. */
const METADATA_TIMEOUT_MS = 5000;

export type VideoCheck =
  | { ok: true; objectUrl: string; durationSeconds: number | null; durationVerified: boolean }
  | { ok: false; reason: string };

export interface VideoCheckDeps {
  createUrl?: (file: File) => string;
  revokeUrl?: (url: string) => void;
  readDuration?: (url: string) => Promise<number | null>;
  maxBytes?: number;
  maxSeconds?: number;
}

/** Lê só os metadados num `<video preload="metadata">` oculto; `null` se não conseguir. */
export function readDurationFromUrl(url: string, timeoutMs = METADATA_TIMEOUT_MS): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let done = false;
    const finish = (value: number | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export async function validateVideoFile(file: File, deps: VideoCheckDeps = {}): Promise<VideoCheck> {
  const {
    createUrl = (f) => URL.createObjectURL(f),
    revokeUrl = (u) => URL.revokeObjectURL(u),
    readDuration = readDurationFromUrl,
    maxBytes = MAX_VIDEO_MB * 1024 * 1024,
    maxSeconds = MAX_VIDEO_SECONDS,
  } = deps;

  const isMp4Name = /\.mp4$/i.test(file.name);
  const typeOk = file.type === "" || file.type === "video/mp4";
  if (!isMp4Name || !typeOk) return { ok: false, reason: "Envie um arquivo MP4." };
  if (file.size > maxBytes) return { ok: false, reason: `O vídeo passa de ${Math.round(maxBytes / (1024 * 1024))} MB.` };

  const objectUrl = createUrl(file);
  const duration = await readDuration(objectUrl);
  if (duration === null) return { ok: true, objectUrl, durationSeconds: null, durationVerified: false };
  if (duration > maxSeconds) {
    revokeUrl(objectUrl);
    return { ok: false, reason: `O vídeo passa de ${Math.round(maxSeconds / 60)} minutos.` };
  }
  return { ok: true, objectUrl, durationSeconds: Math.round(duration), durationVerified: true };
}
