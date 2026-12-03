import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Toast, type ToastAction, type ToastData, type ToastVariant } from "./Toast";

/** Duração padrão do toast, como no protótipo (FR-050). */
export const TOAST_DURATION_MS = 2600;

export interface ShowToastOptions {
  variant?: ToastVariant;
  /** Toast com ação não expira: fica até ser dispensado ou a ação ser usada (FR-050). */
  action?: ToastAction;
}

export interface ToastApi {
  show: (message: string, options?: ShowToastOptions) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string, action?: ToastAction) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Um toast por vez: o novo substitui o anterior (FR-050). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<ToastData | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback(() => setCurrent(null), []);
  const show = useCallback((message: string, options: ShowToastOptions = {}) => {
    setCurrent({ id: nextId.current++, message, variant: options.variant ?? "success", action: options.action });
  }, []);

  useEffect(() => {
    if (!current || current.action) return;
    const id = current.id;
    const timer = window.setTimeout(() => {
      setCurrent((t) => (t && t.id === id ? null : t));
    }, TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [current]);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (m) => show(m, { variant: "success" }),
      error: (m) => show(m, { variant: "error" }),
      warning: (m, action) => show(m, { variant: "warning", action }),
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Região viva sempre presente: o leitor de tela anuncia cada toast novo. */}
      <div role="status" aria-live="polite" aria-atomic="true" className="toast-region">
        {current && <Toast key={current.id} toast={current} onDismiss={dismiss} />}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa estar dentro de <ToastProvider>");
  return ctx;
}
