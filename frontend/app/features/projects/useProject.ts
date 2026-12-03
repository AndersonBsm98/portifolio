import { useCallback, useEffect, useRef, useState } from "react";
import { api, isAbortError, isApiError, type ProjectPrivate, type ProjectPublic } from "@/api";

export type ProjectState =
  | { status: "loading" }
  | { status: "ready"; project: ProjectPublic | ProjectPrivate }
  | { status: "notFound" }
  | { status: "error"; error: unknown };

export interface UseProject {
  state: ProjectState;
  /** Relê o projeto mantendo o atual na tela (sem voltar ao carregamento). */
  reload: () => void;
  /** Falha de carga de mídia: relê o projeto uma única vez para renovar os links (FR-018). */
  onMediaExpired: () => void;
  /** Troca o projeto na tela pela versão devolvida por uma ação (salvar, publicar…). */
  replace: (project: ProjectPublic | ProjectPrivate) => void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `GET /projects/{id}`: inexistente, rascunho sem sessão ou id inválido → `notFound` (FR-005). */
export function useProject(id: string, opts: { auth?: boolean; enabled?: boolean } = {}): UseProject {
  const auth = Boolean(opts.auth);
  // `false` enquanto a sessão é confirmada: evita um "Não encontrado" momentâneo num rascunho.
  const enabled = opts.enabled ?? true;
  const [state, setState] = useState<ProjectState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const mediaRetried = useRef(false);

  // Novo projeto: volta ao carregamento e libera uma nova renovação de mídia.
  useEffect(() => {
    setState({ status: "loading" });
    mediaRetried.current = false;
  }, [id]);

  useEffect(() => {
    if (!enabled) return;
    if (!UUID.test(id)) {
      setState({ status: "notFound" });
      return;
    }
    const controller = new AbortController();
    api.projects
      .get(id, { auth, signal: controller.signal })
      .then((project) => setState({ status: "ready", project }))
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        if (isApiError(error) && (error.code === "PROJECT_NOT_FOUND" || error.status === 404 || error.status === 422)) {
          setState({ status: "notFound" });
          return;
        }
        // Com o projeto já na tela, uma releitura que falha não o derruba.
        setState((s) => (s.status === "ready" ? s : { status: "error", error }));
      });
    return () => controller.abort();
  }, [id, auth, enabled, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const onMediaExpired = useCallback(() => {
    if (mediaRetried.current) return;
    mediaRetried.current = true;
    setAttempt((n) => n + 1);
  }, []);

  const replace = useCallback((project: ProjectPublic | ProjectPrivate) => setState({ status: "ready", project }), []);

  return { state, reload, onMediaExpired, replace };
}
