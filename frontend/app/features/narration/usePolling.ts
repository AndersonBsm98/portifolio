import { useEffect, useRef } from "react";

const envInterval = Number(import.meta.env.VITE_POLL_INTERVAL_MS);
export const POLL_INTERVAL_MS = Number.isFinite(envInterval) && envInterval > 0 ? envInterval : 3000;

/**
 * Polling leve (data-model §5; tasks.md T106): chama `fn` a cada `intervalMs` enquanto `active`,
 * sem sobrepor chamadas (a próxima só é agendada quando a anterior termina), pausa com a aba
 * oculta, consulta na hora ao voltar e para ao desmontar.
 */
export function usePolling(fn: () => Promise<unknown>, active: boolean, intervalMs: number = POLL_INTERVAL_MS): void {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!active) return;
    let timer: number | undefined;
    let running = false;
    let stopped = false;

    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || document.visibilityState === "hidden") return;
      timer = window.setTimeout(run, intervalMs);
    };

    async function run() {
      if (stopped || running || document.visibilityState === "hidden") return;
      running = true;
      try {
        await fnRef.current();
      } catch {
        // Uma consulta que falha não derruba o polling; a próxima tenta de novo.
      } finally {
        running = false;
        schedule();
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "hidden") window.clearTimeout(timer);
      else if (!running) void run();
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, intervalMs]);
}
