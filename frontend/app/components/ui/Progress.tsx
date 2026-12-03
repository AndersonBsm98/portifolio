import "./Progress.css";

export interface ProgressProps {
  /** 0–100. */
  value: number;
  /** Rótulo acessível (ex.: "Progresso do envio"). */
  label: string;
  className?: string;
}

/** Barra `.progress` com `role="progressbar"`. */
export function Progress({ value, label, className }: ProgressProps) {
  const v = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  return (
    <div
      className={className ? `progress ${className}` : "progress"}
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${v}%` }} />
    </div>
  );
}
