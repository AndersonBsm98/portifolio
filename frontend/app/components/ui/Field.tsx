import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { Icon } from "./Icon";
import "./Field.css";

interface CommonProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  /** Mensagem de erro do campo (ícone `alert`, `aria-invalid`, `aria-describedby`). */
  error?: ReactNode;
  /**
   * Limite exibido como contador `n/máx` (Geist Mono). Acima do limite o contador fica em erro,
   * mas o valor **não** é cortado (o atributo `maxlength` não é aplicado).
   */
  maxLength?: number;
  className?: string;
}

type InputFieldProps = CommonProps & { as?: "input" } & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "maxLength">;
type TextareaFieldProps = CommonProps & { as: "textarea" } & Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    "id" | "maxLength"
  >;

export type FieldProps = InputFieldProps | TextareaFieldProps;

export function Field(props: FieldProps) {
  const { id, label, hint, error, maxLength, className, as: _as, ...control } = props;
  const length = typeof control.value === "string" ? [...control.value].length : 0;
  const over = maxLength !== undefined && length > maxLength;

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-err` : undefined;
  const countId = maxLength !== undefined ? `${id}-count` : undefined;
  const describedBy = [errorId, hintId, countId, control["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  const invalid = Boolean(error) || over || undefined;

  const cls = ["field", (error || over) && "is-err", className].filter(Boolean).join(" ");
  const shared = { id, className: "input", "aria-describedby": describedBy, "aria-invalid": invalid };

  return (
    <div className={cls}>
      <label className="label muted" htmlFor={id}>
        {label}
      </label>
      {props.as === "textarea" ? (
        <textarea {...(control as TextareaHTMLAttributes<HTMLTextAreaElement>)} {...shared} />
      ) : (
        <input {...(control as InputHTMLAttributes<HTMLInputElement>)} {...shared} />
      )}
      {(error || hint || countId) && (
        <div className="field__foot">
          <div className="field__hints">
            {error && (
              <span id={errorId} className="hint err">
                <Icon name="alert" size={14} />
                {error}
              </span>
            )}
            {hint && (
              <span id={hintId} className="hint">
                {hint}
              </span>
            )}
          </div>
          {countId && (
            <span id={countId} className={over ? "mono field__count err" : "mono field__count"}>
              {length}/{maxLength}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** `.promptbox`: bloco somente leitura com rótulo `overline-sm` e texto em Geist Mono. */
export function PromptBox({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="promptbox">
      <div className="overline-sm subtle">{label}</div>
      <p className="mono muted">{children}</p>
    </div>
  );
}
