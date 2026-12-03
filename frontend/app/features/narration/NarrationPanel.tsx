import { useId, useMemo, useState, type ReactNode } from "react";
import type { Segment } from "@/api";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Markdown } from "@/features/markdown/Markdown";
import { AudioPlayer } from "./AudioPlayer";
import { hideOpenPoints, summarySection } from "./sections";
import { SegmentList } from "./SegmentList";
import "./NarrationPanel.css";

/** `.aitag`: a tag dourada "Narração IA" (único uso do `--spark` fora das ações de IA, FR-021). */
export function AiTag() {
  return (
    <span className="aitag">
      <Icon name="zap" size={14} />
      Narração IA
    </span>
  );
}

export interface NarrationShellProps {
  /** Badge de estado ao lado da tag (estados do proprietário, US6). */
  badge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** Moldura `.narr` com o cabeçalho da tag; os estados do proprietário (US6) usam a mesma moldura. */
export function NarrationShell({ badge, children, footer }: NarrationShellProps) {
  return (
    <Panel className="narr" aria-label="Narração IA">
      <header className="narr__head">
        <AiTag />
        {badge}
      </header>
      {children}
      {footer && <footer className="nfoot">{footer}</footer>}
    </Panel>
  );
}

export interface NarrationPanelProps {
  title: string;
  /** Markdown da apresentação técnica. */
  text: string;
  /** URL relativa do áudio; sem ela, "Ouvir voz" não aparece (FR-017). */
  audioUrl?: string | null;
  /** Mostra "Pontos a confirmar" (só o proprietário, FR-022). */
  showOpenPoints?: boolean;
  onMediaExpired?: () => void;
  /** Ações extras do rodapé (proprietário, US6). */
  actions?: ReactNode;
  badge?: ReactNode;
  /** Narração aprovada segmentada (feature 006): texto simples + trechos com horário. */
  segments?: Segment[] | null;
  /** Trecho em destaque com a narração sincronizada ligada. */
  activeIndex?: number | null;
  /** Controle "Ouvir narração" (só com segmentos). */
  voiceControl?: ReactNode;
}

/**
 * Narração segmentada na página pública (ui-narration §3): o texto corrido em parágrafos simples
 * (NÃO Markdown, para que `*` e `_` não virem formatação) e os trechos com horário recolhíveis.
 */
function SegmentedNarration({ segments, activeIndex, voiceControl, badge }: {
  segments: Segment[];
  activeIndex: number | null;
  voiceControl?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <NarrationShell badge={badge}>
      <div className="narr__body segtext">
        {segments.map((s, i) => (
          <p key={i} className="body">
            {s.text}
          </p>
        ))}
      </div>
      {voiceControl && <div>{voiceControl}</div>}
      <SegmentList segments={segments} activeIndex={activeIndex} collapsible />
    </NarrationShell>
  );
}

/** Visão de leitura da apresentação: resumo, expandir/recolher e "Ouvir voz" (FR-019, FR-022). */
export function NarrationPanel({
  title,
  text,
  audioUrl,
  showOpenPoints = false,
  onMediaExpired,
  actions,
  badge,
  segments,
  activeIndex = null,
  voiceControl,
}: NarrationPanelProps) {
  const bodyId = useId();
  const [expanded, setExpanded] = useState(false);
  const [listening, setListening] = useState(false);

  const full = useMemo(() => (showOpenPoints ? text.trim() : hideOpenPoints(text).trim()), [text, showOpenPoints]);
  const summary = useMemo(() => summarySection(full), [full]);
  const expandable = summary !== full;

  if (segments?.length) {
    return <SegmentedNarration segments={segments} activeIndex={activeIndex} voiceControl={voiceControl} badge={badge} />;
  }

  const showListen = Boolean(audioUrl) && !listening;
  const footer =
    showListen || actions ? (
      <>
        {showListen && (
          <Button variant="outline" size="sm" icon="mic" onClick={() => setListening(true)}>
            Ouvir voz
          </Button>
        )}
        {actions}
      </>
    ) : undefined;

  return (
    <NarrationShell badge={badge} footer={footer}>
      <div id={bodyId} className="narr__body">
        <Markdown>{expanded || !expandable ? full : summary}</Markdown>
      </div>
      {expandable && (
        <div>
          <Button
            variant="ghost"
            size="sm"
            icon={expanded ? "arrowL" : "arrowR"}
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? "Recolher" : "Ler apresentação completa"}
          </Button>
        </div>
      )}
      {audioUrl && listening && (
        <AudioPlayer audioUrl={audioUrl} title={title} autoPlay onMediaExpired={onMediaExpired} />
      )}
    </NarrationShell>
  );
}
