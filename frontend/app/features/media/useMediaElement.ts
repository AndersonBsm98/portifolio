import { useCallback, useEffect, useRef } from "react";
import { registerMedia } from "./mediaCoordinator";

/**
 * Ref de `<video>`/`<audio>` registrado no `mediaCoordinator` e com `onError` que chama
 * `onExpired` uma única vez por URL (renovação de link assinado, FR-018).
 */
export function useMediaElement<T extends HTMLMediaElement>(src: string | null, onExpired?: () => void) {
  const ref = useRef<T | null>(null);
  const unregister = useRef<(() => void) | null>(null);
  const reported = useRef<string | null>(null);

  const setRef = useCallback((el: T | null) => {
    unregister.current?.();
    unregister.current = null;
    ref.current = el;
    if (el) unregister.current = registerMedia(el);
  }, []);

  useEffect(() => () => unregister.current?.(), []);

  const onError = useCallback(() => {
    if (!src || reported.current === src) return;
    reported.current = src;
    onExpired?.();
  }, [src, onExpired]);

  return { ref, setRef, onError };
}
