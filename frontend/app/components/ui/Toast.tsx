import { Icon, type IconName } from "./Icon";
import { IconButton } from "./IconButton";
import "./Toast.css";

export type ToastVariant = "success" | "error" | "warning";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastData {
  id: number;
  message: string;
  variant: ToastVariant;
  action?: ToastAction;
}

const ICONS: Record<ToastVariant, IconName> = { success: "check", error: "alert", warning: "clock" };

export interface ToastProps {
  toast: ToastData;
  onDismiss: () => void;
}

/** Pílula `.toast`. Os anúncios ficam na região viva do `ToastProvider`. */
export function Toast({ toast, onDismiss }: ToastProps) {
  const cls = ["toast", `toast--${toast.variant}`, toast.action && "toast--action"].filter(Boolean).join(" ");
  return (
    <div className={cls} data-variant={toast.variant}>
      <Icon name={ICONS[toast.variant]} size={16} className="toast__icon" />
      <span>{toast.message}</span>
      {toast.action && (
        <>
          <button
            type="button"
            className="toast__action"
            onClick={() => {
              toast.action?.onClick();
              onDismiss();
            }}
          >
            {toast.action.label}
          </button>
          <IconButton icon="x" label="Dispensar aviso" iconSize={14} onClick={onDismiss} />
        </>
      )}
    </div>
  );
}
