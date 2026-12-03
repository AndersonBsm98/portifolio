import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { charCount } from "@/lib/validation";
import { Markdown } from "./Markdown";
import "@/components/ui/Field.css";
import "./MarkdownEditor.css";

export interface MarkdownEditorProps {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  /** Limite exibido no contador; acima dele o contador fica em erro, sem truncar. */
  maxLength: number;
  rows?: number;
  placeholder?: string;
  /** Avisos fixos acima do campo (ex.: "Pontos a confirmar" não aparece para visitantes). */
  notice?: ReactNode;
  /** Transformação aplicada só na pré-visualização (ex.: ocultar "Pontos a confirmar"). */
  previewTransform?: (md: string) => string;
  error?: string | null;
  disabled?: boolean;
}

type Tab = "edit" | "preview";

/**
 * Editor de Markdown com abas "Editar" e "Pré-visualizar" (FR-047; tasks.md T087). A prévia usa o
 * mesmo `Markdown` da página pública: o proprietário vê o que o visitante verá.
 */
export function MarkdownEditor({
  id,
  label,
  value,
  onChange,
  maxLength,
  rows = 12,
  placeholder,
  notice,
  previewTransform,
  error,
  disabled = false,
}: MarkdownEditorProps) {
  const base = useId();
  const [tab, setTab] = useState<Tab>("edit");
  const length = charCount(value);
  const over = length > maxLength;
  const errId = `${id}-err`;
  const countId = `${id}-count`;
  const tabs: Tab[] = ["edit", "preview"];

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = tab === "edit" ? "preview" : "edit";
      setTab(next);
      document.getElementById(`${base}-tab-${next}`)?.focus();
    }
  };

  const preview = previewTransform ? previewTransform(value) : value;

  return (
    <div className={error || over ? "mdedit field is-err" : "mdedit field"}>
      <div className="mdedit__bar">
        <label className="label muted" htmlFor={id}>
          {label}
        </label>
        <div className="mdedit__tabs" role="tablist" aria-label="Modo do editor" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button
              key={t}
              id={`${base}-tab-${t}`}
              type="button"
              role="tab"
              aria-selected={tab === t}
              aria-controls={`${base}-panel-${t}`}
              tabIndex={tab === t ? 0 : -1}
              className={tab === t ? "mdedit__tab is-on" : "mdedit__tab"}
              onClick={() => setTab(t)}
            >
              {t === "edit" ? "Editar" : "Pré-visualizar"}
            </button>
          ))}
        </div>
      </div>
      {notice && <div className="mdedit__notice">{notice}</div>}
      <div id={`${base}-panel-edit`} role="tabpanel" aria-labelledby={`${base}-tab-edit`} hidden={tab !== "edit"}>
        <textarea
          id={id}
          className="input mono mdedit__area"
          rows={rows}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          spellCheck
          onChange={(e) => onChange(e.currentTarget.value)}
          aria-invalid={error || over ? true : undefined}
          aria-describedby={[error ? errId : null, countId].filter(Boolean).join(" ")}
        />
      </div>
      <div
        id={`${base}-panel-preview`}
        role="tabpanel"
        aria-labelledby={`${base}-tab-preview`}
        hidden={tab !== "preview"}
        className="mdedit__preview"
      >
        {preview.trim() ? <Markdown>{preview}</Markdown> : <p className="body muted">Nada para pré-visualizar.</p>}
      </div>
      <div className="field__foot">
        <div className="field__hints">
          {error && (
            <span id={errId} className="hint err">
              <Icon name="alert" size={14} />
              {error}
            </span>
          )}
        </div>
        <span id={countId} className={over ? "mono field__count err" : "mono field__count"}>
          {length.toLocaleString("pt-BR")}/{maxLength.toLocaleString("pt-BR")}
        </span>
      </div>
    </div>
  );
}
