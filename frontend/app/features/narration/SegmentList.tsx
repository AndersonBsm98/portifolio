/**
 * Trechos da narração segmentada com horário (feature 006; ui-narration §2 e §3; Desvio visual
 * aprovado "SegmentList"). Só leitura: a edição fica no SegmentEditor.
 */
import { useId, useState } from "react";
import type { NarrationWarning, Segment } from "@/api";
import { Icon } from "@/components/ui/Icon";
import { formatTimestamp } from "@/lib/format";

const WARNING_TEXT: Record<NarrationWarning["code"], string> = {
  SPEECH_RATE_HIGH: "rápido demais para a fala",
  SPEECH_RATE_LOW: "lento demais para a fala",
  LOW_COVERAGE: "a narração cobre pouco do vídeo",
  REPETITION: "texto repetido de outro trecho",
};

/** "Trecho 2: 4,0 palavras/s, rápido demais para a fala". */
export function warningText(w: NarrationWarning): string {
  const what = WARNING_TEXT[w.code] ?? "confira este trecho";
  const detail = w.code.startsWith("SPEECH_RATE") ? `${w.detail.split(" (")[0]}, ${what}` : what;
  return w.segment_index === null ? `Narração: ${detail}` : `Trecho ${w.segment_index + 1}: ${detail}`;
}

export interface SegmentListProps {
  segments: Segment[];
  warnings?: NarrationWarning[];
  /** Trecho em destaque (narração sincronizada ligada). */
  activeIndex?: number | null;
  /** Recolhida por padrão, com o botão "Ver trechos com horário". */
  collapsible?: boolean;
}

export function SegmentList({ segments, warnings = [], activeIndex = null, collapsible = false }: SegmentListProps) {
  const [open, setOpen] = useState(!collapsible);
  const listId = useId();
  const general = warnings.filter((w) => w.segment_index === null);

  const list = (
    <ol className="seglist" id={listId} aria-label="Trechos da narração com horário">
      {segments.map((s, i) => {
        const own = warnings.filter((w) => w.segment_index === i);
        const active = activeIndex === i;
        return (
          <li
            key={`${i}-${s.start}`}
            className={active ? "seglist__item is-active" : "seglist__item"}
            aria-current={active ? "true" : undefined}
            data-testid="segment"
          >
            <span className="mono seglist__time">
              {formatTimestamp(s.start)}–{formatTimestamp(s.end)}
            </span>
            <p className="body seglist__text">{s.text}</p>
            {own.map((w) => (
              <span key={w.code} className="hint seglist__warn">
                <Icon name="alert" size={14} />
                {warningText(w)}
              </span>
            ))}
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="segments">
      {general.map((w) => (
        <span key={w.code} className="hint seglist__warn">
          <Icon name="alert" size={14} />
          {warningText(w)}
        </span>
      ))}
      {collapsible && (
        <button type="button" className="seclink" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
          {open ? "Ocultar trechos com horário" : "Ver trechos com horário"}
        </button>
      )}
      {open && list}
    </div>
  );
}
