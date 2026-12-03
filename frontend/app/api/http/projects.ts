/** Projetos no backend real (contracts/api-consumption.md §1). */
import { ApiError, request, tokenStore } from "../http";
import type { ProjectPrivate, ProjectPublic, ProjectsApi, PublishResponse } from "../types";

const path = (id: string) => `/projects/${encodeURIComponent(id)}`;

export const projects: ProjectsApi = {
  /** `GET /projects`: só publicados, `published_at DESC`. */
  listPublished(opts) {
    return request<ProjectPublic[]>("/projects", { signal: opts?.signal });
  },

  /**
   * `GET /projects/{id}`: público sem token; privado com Bearer válido.
   * Um Bearer inválido responde 401 (não cai para a visão pública): a sessão é descartada
   * (`session:invalid`, disparado por `request`) e a leitura é refeita sem token
   * (api-consumption §2).
   */
  async get(id, opts) {
    const auth = Boolean(opts?.auth && tokenStore.get());
    try {
      return await request<ProjectPublic | ProjectPrivate>(path(id), { auth, signal: opts?.signal });
    } catch (err) {
      if (auth && err instanceof ApiError && err.status === 401) {
        return request<ProjectPublic>(path(id), { signal: opts?.signal });
      }
      throw err;
    }
  },

  /** `GET /projects/drafts`: só rascunhos, `updated_at DESC`. */
  listDrafts(opts) {
    return request<ProjectPrivate[]>("/projects/drafts", { auth: true, signal: opts?.signal });
  },

  /** `POST /projects`: `title` obrigatório; os demais opcionais (D-13). */
  create(input, opts) {
    return request<ProjectPrivate>("/projects", { method: "POST", body: input, auth: true, signal: opts?.signal });
  },

  /** `PATCH /projects/{id}` só com os campos alterados (`null` limpa os textos opcionais). */
  update(id, patch, opts) {
    return request<ProjectPrivate>(path(id), { method: "PATCH", body: patch, auth: true, signal: opts?.signal });
  },

  /** `POST /projects/{id}/publish` → `ProjectPrivate` + `warnings?` (GAP-05). */
  publish(id, opts) {
    return request<PublishResponse>(`${path(id)}/publish`, { method: "POST", auth: true, signal: opts?.signal });
  },

  unpublish(id, opts) {
    return request<ProjectPrivate>(`${path(id)}/unpublish`, { method: "POST", auth: true, signal: opts?.signal });
  },

  /** `DELETE /projects/{id}` → 204. */
  async remove(id, opts) {
    await request<void>(path(id), { method: "DELETE", auth: true, signal: opts?.signal });
  },
};
