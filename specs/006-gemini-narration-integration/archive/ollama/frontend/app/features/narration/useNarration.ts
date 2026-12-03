/**
 * Ciclo de narração e áudio no cliente (data-model §5; FR-044, FR-045; tasks.md T106).
 * Lê `GET /narration`, faz polling enquanto houver `processing` e, quando o backend diverge do
 * projeto na tela (concluiu, falhou), relê o projeto para atualizar badges, texto e URLs.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, isApiError, type NarrationState, type ProjectPrivate } from "@/api";
import { useToast } from "@/components/ui/ToastProvider";
import { errorMessage } from "@/lib/errors";
import { usePolling } from "./usePolling";

export type StartResult = "started" | "exists" | "failed";

export interface UseNarrationOptions {
  project: ProjectPrivate;
  onProject: (project: ProjectPrivate) => void;
  reload: () => void;
  /** Antes de gerar: salva o direcionamento pendente; `false` cancela a geração. */
  beforeStart?: () => Promise<boolean>;
}

export interface UseNarration {
  state: NarrationState | null;
  busy: null | "narration" | "audio";
  start: (overwrite: boolean) => Promise<StartResult>;
  startAudio: () => Promise<void>;
}

export function useNarration({ project, onProject, reload, beforeStart }: UseNarrationOptions): UseNarration {
  const toast = useToast();
  const [state, setState] = useState<NarrationState | null>(null);
  const [busy, setBusy] = useState<UseNarration["busy"]>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  const fetchState = useCallback(async () => {
    const s = await api.narration.state(projectRef.current.id);
    setState(s);
    const p = projectRef.current;
    // Concluiu, falhou ou mudou em outra aba: relê o projeto inteiro.
    if (s.narration_status !== p.narration_status || s.audio_status !== p.audio_status) reload();
    return s;
  }, [reload]);

  // Estado inicial (versão do prompt, início da geração) ao abrir o projeto.
  useEffect(() => {
    setState(null);
    fetchState().catch(() => undefined);
  }, [project.id, fetchState]);

  const processing = project.narration_status === "processing" || project.audio_status === "processing";
  usePolling(fetchState, processing);

  const handleError = (err: unknown) => {
    if (isApiError(err) && err.code === "UNAUTHORIZED") return;
    if (isApiError(err) && err.code === "PROJECT_PUBLISHED") {
      toast.error("Despublique o projeto para gerar uma nova apresentação.");
      return;
    }
    toast.error(errorMessage(err));
    if (isApiError(err) && err.status === 409) reload();
  };

  const start = useCallback(
    async (overwrite: boolean): Promise<StartResult> => {
      if (busy) return "failed";
      setBusy("narration");
      try {
        if (beforeStart && !(await beforeStart())) return "failed";
        await api.narration.start(projectRef.current.id, overwrite);
        onProject({ ...projectRef.current, narration_status: "processing", narration_error: null });
        await fetchState().catch(() => undefined);
        return "started";
      } catch (err) {
        if (isApiError(err) && err.code === "NARRATION_EXISTS") return "exists";
        handleError(err);
        return "failed";
      } finally {
        setBusy(null);
      }
    },
    [busy, beforeStart, onProject, fetchState],
  );

  const startAudio = useCallback(async () => {
    if (busy) return;
    setBusy("audio");
    try {
      await api.narration.startAudio(projectRef.current.id);
      onProject({ ...projectRef.current, audio_status: "processing", audio_error: null });
      await fetchState().catch(() => undefined);
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  }, [busy, onProject, fetchState]);

  return { state, busy, start, startAudio };
}
