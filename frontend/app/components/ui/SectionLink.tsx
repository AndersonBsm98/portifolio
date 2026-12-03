import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "./Icon";
import "./SectionLink.css";

export interface SectionLinkProps {
  children: ReactNode;
  /** Rota interna (link do roteador). */
  to?: string;
  /** URL externa: abre em nova aba com `rel="noopener noreferrer"`. */
  href?: string;
  /** `.back`: seta para a esquerda antes do texto ("← Projetos"). */
  back?: boolean;
  className?: string;
}

/** `.seclink` ("Ver todos →") e `.back` ("← Projetos"). */
export function SectionLink({ children, to, href, back = false, className }: SectionLinkProps) {
  const cls = ["seclink", back && "back", className].filter(Boolean).join(" ");
  const content = back ? (
    <>
      <Icon name="arrowL" size={16} /> {children}
    </>
  ) : (
    <>
      {children} <Icon name="arrowR" size={16} />
    </>
  );
  if (href !== undefined) {
    return (
      <a className={cls} href={href} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    );
  }
  return (
    <Link className={cls} to={to ?? "/"}>
      {content}
    </Link>
  );
}
