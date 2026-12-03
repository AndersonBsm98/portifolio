import { useEffect, useRef, type RefObject } from "react";
import { useLocation } from "react-router";

/**
 * Ao trocar de rota (FR-004): rola ao topo, fecha o menu móvel e move o foco para o `<main>`
 * (que deve ter `tabIndex={-1}`). Não age no primeiro carregamento, para não roubar o foco
 * inicial do documento.
 */
export function useRouteChange(mainRef: RefObject<HTMLElement | null>, onNavigate?: () => void): void {
  const { pathname } = useLocation();
  const previous = useRef<string | null>(null);
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  });

  useEffect(() => {
    if (previous.current === null) {
      previous.current = pathname;
      return;
    }
    if (previous.current === pathname) return;
    previous.current = pathname;

    onNavigateRef.current?.();
    try {
      window.scrollTo({ top: 0, left: 0 });
    } catch {
      // Ambientes sem rolagem (jsdom) não implementam scrollTo.
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, mainRef]);
}
