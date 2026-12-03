import { useState, type KeyboardEvent } from "react";
import { Chip, Chips } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { LIMITS, validateTechItem } from "@/lib/validation";
import "@/components/ui/Field.css";
import "./TechInput.css";

export interface TechInputProps {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** Erro da lista vindo do formulário ou do backend. */
  error?: string | null;
}

/**
 * Tecnologias como chips removíveis + campo que adiciona com Enter ou vírgula (FR-032).
 * Recusa vazio, mais de 40 caracteres, duplicado (sem diferenciar maiúsculas) e mais de 8 itens.
 */
export function TechInput({ id, value, onChange, error }: TechInputProps) {
  const [text, setText] = useState("");
  const [itemError, setItemError] = useState<string | null>(null);
  const inputId = `${id}-input`;
  const errId = `${id}-err`;
  const countId = `${id}-count`;
  const shown = itemError ?? error ?? null;

  const add = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) {
      if (raw.trim() === "" && raw.length > 0) setItemError(validateTechItem("", value));
      return;
    }
    let next = [...value];
    for (const part of parts) {
      const problem = validateTechItem(part, next);
      if (problem) {
        setItemError(problem);
        onChange(next);
        setText(part);
        return;
      }
      next = [...next, part];
    }
    setItemError(null);
    onChange(next);
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(text);
    } else if (e.key === "Backspace" && text === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div id={id} className={shown ? "field techinput is-err" : "field techinput"}>
      <label className="label muted" htmlFor={inputId}>
        Tecnologias
      </label>
      {value.length > 0 && (
        <Chips className="techinput__chips">
          {value.map((t) => (
            <Chip
              key={t}
              variant="removable"
              label={t}
              onRemove={() => {
                onChange(value.filter((v) => v !== t));
                setItemError(null);
              }}
            />
          ))}
        </Chips>
      )}
      <input
        id={inputId}
        className="input"
        value={text}
        placeholder={value.length >= LIMITS.technologiesMax ? "Limite atingido" : "Digite e aperte Enter"}
        onChange={(e) => {
          const v = e.currentTarget.value;
          if (v.includes(",")) add(v);
          else {
            setText(v);
            if (itemError) setItemError(null);
          }
        }}
        onKeyDown={onKeyDown}
        onBlur={() => text.trim() && add(text)}
        aria-invalid={shown ? true : undefined}
        aria-describedby={[shown ? errId : null, countId].filter(Boolean).join(" ")}
      />
      <div className="field__foot">
        <div className="field__hints">
          {shown ? (
            <span id={errId} className="hint err" role="alert">
              <Icon name="alert" size={14} />
              {shown}
            </span>
          ) : (
            <span className="hint">Enter ou vírgula adiciona. Até {LIMITS.technologiesMax}, de 1 a {LIMITS.techMax} caracteres.</span>
          )}
        </div>
        <span id={countId} className={value.length > LIMITS.technologiesMax ? "mono field__count err" : "mono field__count"}>
          {value.length}/{LIMITS.technologiesMax}
        </span>
      </div>
    </div>
  );
}
