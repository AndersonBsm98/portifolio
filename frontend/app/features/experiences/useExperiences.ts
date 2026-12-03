import { useCallback, useEffect, useState } from "react";
import { api, isAbortError, type Experience } from "@/api";
import { staticExperiences } from "./staticExperiences";

/** `fallback`: o servidor não respondeu; mostra o conteúdo estático, sem edição. */
type Status = "loading" | "ready" | "fallback";

export function useExperiences() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ status: Status; items: Experience[] }>({ status: "loading", items: [] });

  useEffect(() => {
    const controller = new AbortController();
    api.experiences
      .list({ signal: controller.signal })
      .then((items) => setState({ status: "ready", items }))
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        // Falha ao reler mantém o que já veio do servidor.
        setState((s) => (s.status === "ready" ? s : { status: "fallback", items: staticExperiences }));
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const removeLocal = useCallback(
    (id: string) => setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) })),
    [],
  );
  const addLocal = useCallback(
    (item: Experience) =>
      setState((s) => {
        const others = item.current ? s.items.map((x) => ({ ...x, current: false })) : s.items;
        return { ...s, items: [item, ...others].sort((a, b) => Number(b.current) - Number(a.current)) };
      }),
    [],
  );
  return { ...state, reload, addLocal, removeLocal };
}
