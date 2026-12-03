/** Trajetória no backend real: leitura pública; criar e excluir exigem sessão. */
import { request } from "../http";
import type { Experience, ExperiencesApi } from "../types";

export const experiences: ExperiencesApi = {
  list(opts) {
    return request<Experience[]>("/experiences", { signal: opts?.signal });
  },
  create(input, opts) {
    return request<Experience>("/experiences", { method: "POST", body: input, auth: true, signal: opts?.signal });
  },
  async remove(id, opts) {
    await request<void>(`/experiences/${encodeURIComponent(id)}`, { method: "DELETE", auth: true, signal: opts?.signal });
  },
};
