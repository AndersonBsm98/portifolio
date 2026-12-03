import { useEffect, useId, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { focusableIn, trapTab } from "@/lib/focus";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import type { IconName } from "./Icon";
import { IconSquare } from "./Panel";
import "./Dialog.css";

export interface DialogProps {
  open: boolean;
  /** Fechar: botão "x", `Escape` (sempre) e — se `closeOnVeil` — clique no véu. */
  onClose: () => void;
  title: ReactNode;
  /** Texto de apoio abaixo do título (`.body muted`). */
  description?: ReactNode;
  /** Ícone do quadrado `.sq` no cabeçalho. */
  icon?: IconName;
  /** Clique no véu fecha (padrão true; desligado em confirmações destrutivas). */
  closeOnVeil?: boolean;
  /** Esconde o botão "x" (confirmações usam "Cancelar"). */
  hideClose?: boolean;
  children?: ReactNode;
}

/**
 * Diálogo modal do protótipo: `role="dialog"`, `aria-modal`, `aria-labelledby`, foco no primeiro
 * campo ao abrir, foco preso (Tab/Shift+Tab), `Escape` fecha e o foco volta a quem abriu.
 */
export function Dialog(props: DialogProps) {
  if (!props.open) return null;
  return createPortal(<DialogInner {...props} />, document.body);
}

function DialogInner({
  onClose,
  title,
  description,
  icon,
  closeOnVeil = true,
  hideClose = false,
  children,
}: DialogProps) {
  const titleId = useId();
  const descId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const pressedOnVeil = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Foco inicial e devolução do foco ao fechar.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = ref.current;
    if (root) {
      const field = root.querySelector<HTMLElement>(
        "input:not([disabled]):not([type=hidden]), textarea:not([disabled]), select:not([disabled])",
      );
      const auto = root.querySelector<HTMLElement>("[data-autofocus]");
      const firstAction = focusableIn(root).find((el) => !el.closest(".dialog__head"));
      (field ?? auto ?? firstAction ?? root).focus();
    }
    return () => {
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  // `Escape` fecha mesmo quando o foco saiu do diálogo (ex.: o botão focado ficou desabilitado).
  useEffect(() => {
    const onDocKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (ref.current && ref.current.contains(event.target as Node)) return; // tratado abaixo
      event.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", onDocKey);
    return () => document.removeEventListener("keydown", onDocKey);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (ref.current) trapTab(event, ref.current);
  };

  const onVeilDown = (event: MouseEvent<HTMLDivElement>) => {
    pressedOnVeil.current = event.target === event.currentTarget;
  };
  const onVeilClick = (event: MouseEvent<HTMLDivElement>) => {
    if (closeOnVeil && pressedOnVeil.current && event.target === event.currentTarget) onClose();
    pressedOnVeil.current = false;
  };

  return (
    <div className="veil" onMouseDown={onVeilDown} onClick={onVeilClick} onKeyDown={onKeyDown}>
      <div
        ref={ref}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        {(icon || !hideClose) && (
          <div className="dialog__head">
            {icon ? <IconSquare icon={icon} size={20} /> : <span />}
            {!hideClose && <IconButton icon="x" label="Fechar" onClick={onClose} />}
          </div>
        )}
        <h2 id={titleId} className="section-title">
          {title}
        </h2>
        {description && (
          <p id={descId} className="body muted">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  text: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Ação destrutiva: botão `danger` e clique no véu desligado. */
  destructive?: boolean;
  loading?: boolean;
  icon?: IconName;
  onConfirm: () => void;
  /** Chamado por "Cancelar" e por `Escape`. */
  onCancel: () => void;
}

/** Variante `confirm`: título, texto, confirmação e "Cancelar" (foco inicial em "Cancelar"). */
export function ConfirmDialog({
  open,
  title,
  text,
  confirmLabel,
  cancelLabel = "Cancelar",
  destructive = false,
  loading = false,
  icon,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      description={text}
      icon={icon}
      closeOnVeil={!destructive}
      hideClose
    >
      <div className="dialog__actions">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={loading} data-autofocus>
          {cancelLabel}
        </Button>
        <Button variant={destructive ? "danger" : "primary"} size="sm" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
