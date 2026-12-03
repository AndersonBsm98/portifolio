import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";
import { Markdown } from "@/features/markdown/Markdown";
import "./TechnicalSpecPanel.css";

export interface TechnicalSpecPanelProps {
  spec: string | null;
  /** Ações do proprietário no cabeçalho ("Editar especificação", US4). */
  actions?: ReactNode;
  /** Conteúdo no lugar do texto (editor do proprietário, US4). */
  children?: ReactNode;
}

/** Painel "Especificação técnica" de largura total; oculto sem texto na visão pública. */
export function TechnicalSpecPanel({ spec, actions, children }: TechnicalSpecPanelProps) {
  const text = spec?.trim() ?? "";
  if (!text && !children && !actions) return null;
  return (
    <Panel className="techspec col" aria-labelledby="techspec-title">
      <div className="techspec__head">
        <h2 className="overline-sm subtle" id="techspec-title">
          Especificação técnica
        </h2>
        {actions}
      </div>
      {children ?? (text && <Markdown>{text}</Markdown>)}
    </Panel>
  );
}
