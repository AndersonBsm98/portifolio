import type { ReactNode } from "react";
import "./PageHeader.css";

export interface PageHeaderProps {
  /** Overline (ex.: "Portfólio"). */
  overline: ReactNode;
  /** Título da página (`h1.page-title`). */
  title: ReactNode;
  /** Texto de apoio (`.lead`); omitido quando vazio. */
  lead?: ReactNode;
  /** Badges ao lado do título (0, 1 ou 2). */
  badges?: ReactNode;
  /** Barra de ações (modo proprietário). */
  actions?: ReactNode;
  className?: string;
}

/** Cabeçalho de página do protótipo, com a entrada `reveal`. */
export function PageHeader({ overline, title, lead, badges, actions, className }: PageHeaderProps) {
  return (
    <header className={className ? `phead reveal ${className}` : "phead reveal"}>
      <div className="overline">{overline}</div>
      <div className="phead__row">
        <h1 className="page-title">{title}</h1>
        {badges && <span className="phead__badges">{badges}</span>}
        {actions && <div className="phead__actions">{actions}</div>}
      </div>
      {lead ? <p className="lead">{lead}</p> : null}
      <span className="hero-bar" aria-hidden="true" />
    </header>
  );
}
