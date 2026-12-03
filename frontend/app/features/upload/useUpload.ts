/**
 * Máquina de envio do vídeo (data-model §4; tasks.md T099):
 * idle → validating → uploading(%) → finalizing → done; e rejected / cancelled / failed.
 *
 * O aviso ao sair durante o envio fica com a página (um único `useBlocker` por vez); ela usa
 * `active` para decidir. Ao desmontar, o envio em curso é abortado.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, isAbortError, isApiError, type ProjectPrivate } from "@/api";
import { useToast } from "@/components/ui/ToastProvider";
import { errorMessage } from "@/lib/errors";
import { validateVideoFile } from "./validateVideoFile";

export type UploadState =
  | { phase: "idle" }
  | { phase: "validating"; fileName: string }
  | { phase: "uploading"; fileName: string; size: number; previewUrl: string; percent: number }
  | { phase: "finalizing"; fileName: string; size: number; previewUrl: string }
  | { phase: "rejected"; reason: string }
  | { phase: "failed"; reason: string };

export interface UseUpload {
  state: UploadState;
  /** Envio em curso nesta aba (validando, enviando ou finalizando). */
  active: boolean;
  start: (file: File) => void;
  cancel: () => void;
  /** Esquece a recusa/falha mostrada. */
  clear: () => void;
}

export interface UseUploadOptions {
  project: ProjectPrivate;
  /** Atualiza o projeto na página (resposta do envio ou estado otimista). */
  onProject: (project: ProjectPrivate) => void;
  reload: () => void;
}

export function useUpload({ project, onProject, reload }: UseUploadOptions): UseUpload {
  const toast = useToast();
  const [state, setState] = useState<UploadState>({ phase: "idle" });
  const controller = useRef<AbortController | null>(null);
  const previewUrl = useRef<string | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  const releasePreview = () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
  };

  // Sair da página aborta o envio e libera a pré-visualização.
  useEffect(
    () => () => {
      controller.current?.abort();
      releasePreview();
    },
    [],
  );

  const start = useCallback(
    async (file: File) => {
      if (controller.current) return;
      const before = projectRef.current;
      setState({ phase: "validating", fileName: file.name });
      const check = await validateVideoFile(file);
      if (!check.ok) {
        setState({ phase: "rejected", reason: check.reason });
        return;
      }
      previewUrl.current = check.objectUrl;
      const ac = new AbortController();
      controller.current = ac;
      setState({ phase: "uploading", fileName: file.name, size: file.size, previewUrl: check.objectUrl, percent: 0 });
      // Cabeçalho e cards mostram "Processando" já no início (FR-039).
      onProject({ ...before, upload_status: "uploading" });

      try {
        const saved = await api.upload.video(before.id, file, {
          signal: ac.signal,
          onProgress: (p) =>
            setState((s) =>
              s.phase !== "uploading" && s.phase !== "finalizing"
                ? s
                : p.phase === "finalizing"
                  ? { phase: "finalizing", fileName: file.name, size: file.size, previewUrl: check.objectUrl }
                  : { ...s, phase: "uploading", percent: p.percent },
            ),
        });
        setState({ phase: "idle" });
        onProject(saved);
        toast.success("Vídeo enviado");
      } catch (err) {
        onProject(before);
        if (isAbortError(err)) {
          setState({ phase: "idle" });
          toast.show("Envio cancelado", { variant: "warning" });
        } else if (isApiError(err) && err.code === "UNAUTHORIZED") {
          setState({ phase: "failed", reason: "Sua sessão terminou. Entre de novo e envie o vídeo outra vez." });
        } else {
          setState({ phase: "failed", reason: errorMessage(err) });
        }
        // O backend decide o estado final (ready com o vídeo anterior, ou failed).
        reload();
      } finally {
        controller.current = null;
        releasePreview();
      }
    },
    [onProject, reload, toast],
  );

  const cancel = useCallback(() => controller.current?.abort(), []);
  const clear = useCallback(() => setState({ phase: "idle" }), []);
  const active = state.phase === "validating" || state.phase === "uploading" || state.phase === "finalizing";

  return { state, active, start: (f) => void start(f), cancel, clear };
}
