import { useEffect, useRef } from "react";
import { useBlocker, type Blocker } from "react-router";

/**
 * Aviso de alterações não salvas (US4 cenário 5; tasks.md T092): bloqueia a navegação interna
 * (React Router) e pede confirmação do navegador ao recarregar ou fechar a aba.
 *
 * `bypass()` libera a próxima navegação (ex.: depois de excluir o projeto).
 */
export function useLeaveGuard(when: boolean): { blocker: Blocker; bypass: () => void } {
  const skip = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && !skip.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Navegadores antigos exigem `returnValue` para mostrar o aviso.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [when]);

  return {
    blocker,
    bypass: () => {
      skip.current = true;
    },
  };
}
