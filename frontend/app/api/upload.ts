/**
 * Envio do vídeo com progresso real (research §8; tasks.md T097). `fetch` não informa o progresso
 * de envio, então usamos `XMLHttpRequest`: `xhr.upload.onprogress` dá os bytes reais, e ao chegar a
 * 100% a fase vira `finalizing` ("Validando vídeo…") até o backend responder.
 */
import { ApiError, apiBaseUrl, emitSessionInvalid, toApiError, tokenStore } from "./http";
import type { ProjectPrivate, UploadApi } from "./types";

export const upload: UploadApi = {
  video(id, file, opts = {}) {
    const { onProgress, signal } = opts;
    return new Promise<ProjectPrivate>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("O envio foi cancelado.", "AbortError"));
        return;
      }
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${apiBaseUrl()}/projects/${encodeURIComponent(id)}/video`);
      xhr.setRequestHeader("Accept", "application/json");
      const token = tokenStore.get();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      let finalizing = false;
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const percent = Math.min(100, Math.floor((e.loaded / e.total) * 100));
        onProgress?.({ phase: "uploading", loaded: e.loaded, total: e.total, percent });
      };
      // Todos os bytes saíram: o backend agora valida (ffprobe, capa).
      xhr.upload.onload = () => {
        if (finalizing) return;
        finalizing = true;
        onProgress?.({ phase: "finalizing", loaded: file.size, total: file.size, percent: 100 });
      };

      const onAbort = () => xhr.abort();
      signal?.addEventListener("abort", onAbort, { once: true });
      const cleanup = () => signal?.removeEventListener("abort", onAbort);

      xhr.onload = () => {
        cleanup();
        const header = (name: string) => xhr.getResponseHeader(name);
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText) as ProjectPrivate);
          } catch {
            reject(new ApiError({ status: xhr.status, code: "INTERNAL_ERROR", message: "", requestId: header("X-Request-ID") ?? undefined }));
          }
          return;
        }
        if (xhr.status === 401) emitSessionInvalid();
        reject(toApiError(xhr.status, xhr.responseText, header));
      };
      xhr.onerror = () => {
        cleanup();
        reject(new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" }));
      };
      xhr.onabort = () => {
        cleanup();
        reject(new DOMException("O envio foi cancelado.", "AbortError"));
      };

      const form = new FormData();
      form.append("file", file, file.name);
      xhr.send(form);
    });
  },
};
