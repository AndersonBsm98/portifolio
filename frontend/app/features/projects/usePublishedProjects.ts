import { useCallback, useEffect, useState } from "react";
import { api, isAbortError, type ProjectPublic } from "@/api";

export type LoadStatus = "loading" | "ready" | "error";

export interface PublishedProjects {
  status: LoadStatus;
  projects: ProjectPublic[];
  /** Erro da última tentativa (para `errorMessage`). */
  error: unknown;
  retry: () => void;
}

/** Lista os projetos publicados (`GET /projects`), na ordem do backend. Cancela ao desmontar. */
export function usePublishedProjects(): PublishedProjects {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Omit<PublishedProjects, "retry">>({
    status: "loading",
    projects: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => (s.status === "loading" ? s : { ...s, status: "loading", error: null }));
    api.projects
      .listPublished({ signal: controller.signal })
      .then((projects) => setState({ status: "ready", projects, error: null }))
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setState({ status: "error", projects: [], error });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
