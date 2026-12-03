/** Narração e áudio no backend real (contrato rotas 7–9; tasks.md T105). */
import { request } from "../http";
import type { JobAccepted, NarrationApi, NarrationState } from "../types";

const base = (id: string) => `/projects/${encodeURIComponent(id)}/narration`;

export const narration: NarrationApi = {
  /** `POST /projects/{id}/narration` com `{ overwrite }` → 202 `JobAccepted`. */
  start(id, overwrite, opts) {
    return request<JobAccepted>(base(id), { method: "POST", body: { overwrite }, auth: true, signal: opts?.signal });
  },
  /** `GET /projects/{id}/narration`: estado para o polling (aplica o watchdog no backend). */
  state(id, opts) {
    return request<NarrationState>(base(id), { auth: true, signal: opts?.signal });
  },
  /** `POST /projects/{id}/narration/audio` → 202 `JobAccepted`. */
  startAudio(id, opts) {
    return request<JobAccepted>(`${base(id)}/audio`, { method: "POST", auth: true, signal: opts?.signal });
  },
};
