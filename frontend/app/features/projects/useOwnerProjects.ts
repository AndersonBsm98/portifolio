import { useCallback, useEffect, useState } from "react";
import { api, isAbortError, isProjectPrivate, type ProjectPrivate, type ProjectPublic } from "@/api";
import type { LoadStatus } from "./usePublishedProjects";

/** Item da lista do proprietário: privado, ou público enquanto o detalhe não chega. */
export type OwnerListItem = { kind: "private"; project: ProjectPrivate } | { kind: "public"; project: ProjectPublic };

export interface OwnerProjects {
  status: LoadStatus;
  items: OwnerListItem[];
  error: unknown;
  retry: () => void;
}

/** Até 4 leituras de detalhe ao mesmo tempo (GAP-02). */
const CONCURRENCY = 4;

async function mapLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const item = items[i];
      if (item !== undefined) await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/**
 * Projetos do proprietário (FR-030): rascunhos (`updated_at DESC`) e depois os publicados na ordem
 * do backend. O estado de processamento dos publicados vem do detalhe privado, lido em paralelo;
 * até ele chegar, o card mostra só "Publicado".
 */
export function useOwnerProjects(enabled: boolean): OwnerProjects {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [items, setItems] = useState<OwnerListItem[]>([]);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = controller.signal;
    setStatus("loading");
    setError(null);

    Promise.all([api.projects.listDrafts({ signal }), api.projects.listPublished({ signal })])
      .then(([drafts, published]) => {
        const sortedDrafts = [...drafts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        setItems([
          ...sortedDrafts.map((project) => ({ kind: "private" as const, project })),
          ...published.map((project) => ({ kind: "public" as const, project })),
        ]);
        setStatus("ready");
        return mapLimited(published, CONCURRENCY, async (pub) => {
          try {
            const full = await api.projects.get(pub.id, { auth: true, signal });
            if (!isProjectPrivate(full)) return;
            setItems((list) =>
              list.map((it) => (it.project.id === full.id ? { kind: "private" as const, project: full } : it)),
            );
          } catch (err) {
            if (isAbortError(err)) throw err;
            // Sem o detalhe, o card continua com "Publicado".
          }
        });
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setError(err);
        setStatus("error");
      });
    return () => controller.abort();
  }, [enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { status, items, error, retry };
}
