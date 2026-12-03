/**
 * URLs de mídia (`/media/projects/{id}/{kind}`) para `<video>`, `<audio>` e `<img>`.
 * O backend devolve URLs relativas; o navegador precisa da origem da API.
 */
import { apiBaseUrl } from "./http";

/** Prefixa `VITE_API_BASE_URL` em URLs que começam com `/media/`; `null` para vazio. */
export function mediaUrl(relative: string | null | undefined): string | null {
  if (relative === null || relative === undefined || relative === "") return null;
  if (relative.startsWith("/media/")) return `${apiBaseUrl()}${relative}`;
  return relative;
}

const MOCK_MEDIA_FILES: Record<string, string> = {
  video: "/mock-media/sample.mp4",
  thumbnail: "/mock-media/sample.jpg",
  audio: "/mock-media/sample.mp3",
};

/**
 * Projetos do seed com vídeo e capa em outro formato (research R13). Ids copiados de
 * `api/mock/seed.ts` (`SEED_IDS.vendas` e `SEED_IDS.monitoramento`); o seed não é importado
 * para não entrar no build `http`.
 */
const MOCK_MEDIA_VARIANT: Record<string, "vertical" | "square"> = {
  "1c8e4d2f-6b3a-4d9f-8e52-7a3b9c4d0f12": "vertical",
  "3eaf6f4b-8d5c-4fb0-8a74-9c5d1e6f2b34": "square",
};

const MOCK_VARIANT_EXT: Record<string, string> = { video: "mp4", thumbnail: "jpg" };

/**
 * Só no modo mock: a mesma URL relativa do contrato é servida pelos arquivos de
 * `public/mock-media/`. Eliminada do build quando `VITE_API_MODE=http` (api/index.ts).
 */
export function mockMediaUrl(relative: string | null | undefined): string | null {
  if (relative === null || relative === undefined || relative === "") return null;
  const match = /^\/media\/projects\/([^/]+)\/(video|thumbnail|audio)(?:[?#].*)?$/.exec(relative);
  if (!match) return relative;
  const [, id = "", kind = ""] = match;
  const variant = MOCK_MEDIA_VARIANT[id];
  const ext = MOCK_VARIANT_EXT[kind];
  if (variant && ext) return `/mock-media/sample-${variant}.${ext}`;
  return MOCK_MEDIA_FILES[kind] ?? relative;
}
