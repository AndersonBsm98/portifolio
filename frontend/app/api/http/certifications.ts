/** Certificações no backend real: leitura pública; escritas exigem sessão. */
import { request } from "../http";
import type { Certification, CertificationsApi } from "../types";

const path = (id: string) => `/certifications/${encodeURIComponent(id)}`;

export const certifications: CertificationsApi = {
  list(opts) {
    return request<Certification[]>("/certifications", { signal: opts?.signal });
  },
  create(input, opts) {
    return request<Certification>("/certifications", { method: "POST", body: input, auth: true, signal: opts?.signal });
  },
  update(id, input, opts) {
    return request<Certification>(path(id), { method: "PUT", body: input, auth: true, signal: opts?.signal });
  },
  async remove(id, opts) {
    await request<void>(path(id), { method: "DELETE", auth: true, signal: opts?.signal });
  },
};
