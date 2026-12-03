/**
 * Ciclo de narração e áudio no cliente (data-model §5; FR-044, FR-045; tasks.md T106).
 * Lê `GET /narration`, faz polling enquanto houver `processing` e, quando o backend diverge do
 * projeto na tela (concluiu, falhou), relê o projeto para atualizar badges, texto e URLs.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  isApiError,
  type NarrationDoc,
  type NarrationMetrics,
  type NarrationStage,
  type NarrationState,
  type ProjectPrivate,
  type Segment,
} from "@/api";
import { useToast } from "@/components/ui/ToastProvider";
import { errorMessage, jobErrorMessage } from "@/lib/errors";
import { usePolling } from "./usePolling";

export type StartResult = "started" | "exists" | "failed";

/** Resultado de salvar a edição: `fields` traz os erros do servidor por campo (`segments[i].start`…). */
export type SaveDraftResult = { ok: true } | { ok: false; fields: Record<string, string> };

export interface UseNarrationOptions {
  project: ProjectPrivate;
  onProject: (project: ProjectPrivate) => void;
  reload: () => void;
  /** Antes de gerar: salva o direcionamento pendente; `false` cancela a geração. */
  beforeStart?: () => Promise<boolean>;
}

export interface UseNarration {
  state: NarrationState | null;
  /** Etapa real da geração (só em `processing`; feature 006). */
  stage: NarrationStage | null;
  /** Narração em revisão (rascunho segmentado). */
  draft: NarrationDoc | null;
  /** Narração aprovada (a que o visitante vê). */
  approved: NarrationDoc | null;
  /** Motivo da última falha, já em pt-BR (`null` fora de `failed`). */
  errorMessage: string | null;
  metrics: NarrationMetrics | null;
  busy: null | "narration" | "audio" | "draft" | "approve";
  start: (overwrite: boolean) => Promise<StartResult>;
  startAudio: () => Promise<void>;
  /** Salva a edição na narração em revisão (nunca publica). */
  saveDraft: (segments: Segment[]) => Promise<SaveDraftResult>;
  /** Aprova a narração em revisão: passa a ser a que o visitante vê. */
  approve: () => Promise<boolean>;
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

  const failed = (state?.narration_status ?? project.narration_status) === "failed";
  const errorText = failed
    ? jobErrorMessage(state?.narration_error ?? project.narration_error, state?.narration_error_message)
    : null;

  const saveDraft = useCallback(
    async (segments: Segment[]): Promise<SaveDraftResult> => {
      setBusy("draft");
      try {
        const s = await api.narration.saveDraft(projectRef.current.id, segments);
        setState(s);
        toast.success("Edição salva na narração em revisão");
        return { ok: true };
      } catch (err) {
        if (isApiError(err) && err.status === 422 && err.details?.length) {
          const fields: Record<string, string> = {};
          for (const d of err.details) fields[d.field] ??= d.issue;
          if (err.code === "NARRATION_SEGMENT_COUNT") toast.error(errorMessage(err));
          return { ok: false, fields };
        }
        handleError(err);
        return { ok: false, fields: {} };
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );

  const approve = useCallback(async (): Promise<boolean> => {
    setBusy("approve");
    try {
      const s = await api.narration.approve(projectRef.current.id);
      setState(s);
      toast.success("Narração aprovada e publicada");
      reload();
      return true;
    } catch (err) {
      handleError(err);
      return false;
    } finally {
      setBusy(null);
    }
  }, [toast, reload]);

  return {
    saveDraft,
    approve,
    state,
    stage: state?.narration_status === "processing" ? (state.narration_stage ?? null) : null,
    draft: state?.draft ?? null,
    approved: state?.approved ?? null,
    errorMessage: errorText,
    metrics: state?.metrics ?? null,
    busy,
    start,
    startAudio,
  };
}
