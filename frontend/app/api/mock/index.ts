/** Adaptador mock (`VITE_API_MODE=mock`), carregado só por importação dinâmica (api/index.ts). */
import { mockMediaUrl } from "../media";
import type { Api } from "../types";
import { auth } from "./auth";
import { db } from "./db";
import { certifications } from "./certifications";
import { experiences } from "./experiences";
import { narration } from "./narration";
import { projects } from "./projects";
import { upload } from "./upload";

export const mockApi: Api = {
  auth,
  projects,
  experiences,
  certifications,
  upload,
  narration,
  media: { url: mockMediaUrl },
};

/** Origem dos dados do mock (marca procurada no build por scripts/check-tokens.mjs --dist). */
export const mockSource: string = db.source;
