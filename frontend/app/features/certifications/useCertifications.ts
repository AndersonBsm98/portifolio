import { useCallback, useEffect, useState } from "react";
import { api, isAbortError, type Certification } from "@/api";

type Status = "loading" | "ready" | "error";

const sorted = (items: Certification[]) => [...items].sort((a, b) => b.issued.localeCompare(a.issued));

/** Cadastro de certificações; sem conteúdo fixo de reserva (FR-013). */
export function useCertifications() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ status: Status; items: Certification[]; error: unknown }>({
    status: "loading",
    items: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    // Reler com a lista na tela não volta ao skeleton.
    setState((s) => (s.status === "error" ? { ...s, status: "loading", error: null } : s));
    api.certifications
      .list({ signal: controller.signal })
      .then((items) => setState({ status: "ready", items, error: null }))
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setState((s) => (s.status === "ready" ? s : { status: "error", items: [], error }));
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  /** Item novo entra antes dos da mesma data. */
  const upsert = useCallback(
    (item: Certification) =>
      setState((s) => {
        const exists = s.items.some((x) => x.id === item.id);
        return { ...s, items: sorted(exists ? s.items.map((x) => (x.id === item.id ? item : x)) : [item, ...s.items]) };
      }),
    [],
  );
  const drop = useCallback((id: string) => setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) })), []);
  return { ...state, reload, upsert, drop };
}
