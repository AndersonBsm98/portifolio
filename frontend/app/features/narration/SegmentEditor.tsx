/**
 * Edição da narração segmentada (feature 006, T047; ui-narration §2; Desvio visual aprovado
 * "SegmentEditor"). Edita só o texto e os horários dos trechos que já existem: não cria, não divide,
 * não junta e não exclui trechos (Clarificação 1, escopo B). Valida ao sair do campo e ao salvar,
 * com as mesmas regras do backend (data-model §3); erros do servidor voltam para o campo certo.
 */
import { useEffect, useMemo, useState } from "react";
import type { NarrationDoc, Segment } from "@/api";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { formatTimestamp, parseTimestamp } from "@/lib/format";

export const SEGMENT_TEXT_MAX = 600;
const END_TOLERANCE_S = 1.0;
const HTML = /<[a-z/!][^>]*>/i;

interface Row {
  start: string;
  end: string;
  text: string;
}

/** Erros por chave do contrato: `segments[i].start`, `segments[i].end`, `segments[i].text`. */
export type FieldErrors = Record<string, string>;

export function validateRows(rows: Row[], duration: number): { segments: Segment[]; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const segments: Segment[] = [];
  const limit = duration + END_TOLERANCE_S;
  let previousEnd: number | null = null;
  rows.forEach((r, i) => {
    const key = (f: string) => `segments[${i}].${f}`;
    const start = parseTimestamp(r.start);
    const end = parseTimestamp(r.end);
    if (start === null) errors[key("start")] = "Use o formato MM:SS.s (ex.: 00:12.5).";
    if (end === null) errors[key("end")] = "Use o formato MM:SS.s (ex.: 00:12.5).";
    if (start !== null && end !== null) {
      if (end <= start) errors[key("end")] = "O fim deve ser depois do início.";
      else if (end > limit) errors[key("end")] = `Depois do fim do vídeo (${formatTimestamp(duration)}).`;
      if (previousEnd !== null && start < previousEnd) errors[key("start")] = "Sobrepõe o trecho anterior.";
    }
    const text = r.text.trim();
    if (!text) errors[key("text")] = "Escreva o texto do trecho.";
    else if ([...r.text].length > SEGMENT_TEXT_MAX) errors[key("text")] = `Use no máximo ${SEGMENT_TEXT_MAX} caracteres.`;
    else if (HTML.test(r.text)) errors[key("text")] = "O texto não pode ter HTML.";
    if (end !== null) previousEnd = end;
    segments.push({ start: start ?? 0, end: end ?? 0, text });
  });
  return { segments, errors };
}

const toRows = (doc: NarrationDoc): Row[] =>
  doc.segments.map((s) => ({ start: formatTimestamp(s.start), end: formatTimestamp(s.end), text: s.text }));

export interface SegmentEditorProps {
  doc: NarrationDoc;
  saving?: boolean;
  /** Salva; devolve os erros do servidor por campo (vazio = salvo). */
  onSave: (segments: Segment[]) => Promise<FieldErrors | null>;
  onCancel: (dirty: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function SegmentEditor({ doc, saving = false, onSave, onCancel, onDirtyChange }: SegmentEditorProps) {
  const initial = useMemo(() => toRows(doc), [doc]);
  const [rows, setRows] = useState<Row[]>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const dirty = rows.some((r, i) => {
    const o = initial[i];
    return !o || r.start !== o.start || r.end !== o.end || r.text !== o.text;
  });

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const set = (i: number, field: keyof Row, value: string) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [field]: value } : r)));

  /** Ao sair do campo: revalida a linha e a seguinte (a ordem depende das duas). */
  const blur = (i: number) => {
    const all = validateRows(rows, doc.duration_seconds).errors;
    setErrors((prev) => {
      const next = { ...prev };
      for (const j of [i, i + 1]) {
        for (const f of ["start", "end", "text"]) {
          const k = `segments[${j}].${f}`;
          if (all[k]) next[k] = all[k];
          else delete next[k];
        }
      }
      return next;
    });
  };

  const save = async () => {
    const { segments, errors: local } = validateRows(rows, doc.duration_seconds);
    setErrors(local);
    if (Object.keys(local).length) return;
    const server = await onSave(segments);
    if (server) setErrors(server);
  };

  return (
    <div className="segedit">
      <ol className="segedit__list" aria-label="Editar trechos da narração">
        {rows.map((r, i) => {
          const id = `seg-${i}`;
          const err = (f: string) => errors[`segments[${i}].${f}`];
          return (
            <li key={i} className="segedit__row" data-testid="segment-editor-row">
              <span className="overline-sm subtle segedit__n">Trecho {i + 1}</span>
              <div className="segedit__times">
                <Field
                  id={`${id}-start`}
                  label="Início"
                  className="mono"
                  inputMode="decimal"
                  autoComplete="off"
                  value={r.start}
                  error={err("start")}
                  onChange={(e) => set(i, "start", e.target.value)}
                  onBlur={() => blur(i)}
                />
                <Field
                  id={`${id}-end`}
                  label="Fim"
                  className="mono"
                  inputMode="decimal"
                  autoComplete="off"
                  value={r.end}
                  error={err("end")}
                  onChange={(e) => set(i, "end", e.target.value)}
                  onBlur={() => blur(i)}
                />
              </div>
              <Field
                as="textarea"
                id={`${id}-text`}
                label="Texto do trecho"
                className="segedit__text"
                rows={3}
                maxLength={SEGMENT_TEXT_MAX}
                value={r.text}
                error={err("text")}
                onChange={(e) => set(i, "text", e.target.value)}
                onBlur={() => blur(i)}
              />
            </li>
          );
        })}
      </ol>
      <div className="segedit__actions">
        <Button variant="ghost" size="sm" onClick={() => onCancel(dirty)} disabled={saving}>
          Descartar
        </Button>
        <Button size="sm" icon="check" loading={saving} onClick={() => void save()}>
          Salvar
        </Button>
      </div>
    </div>
  );
}
