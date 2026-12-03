import { Link } from "react-router";
import { Icon, type IconName } from "@/components/ui/Icon";
import { IconSquare } from "@/components/ui/Panel";
import "./LinkRow.css";

export interface LinkRowProps {
  icon: IconName;
  label: string;
  /** Linha secundária em `mono` (Sobre); ausente em Contato. */
  meta?: string;
  /** `https://…` (nova aba), `mailto:` (mesmo contexto) ou rota interna `/…` (link do roteador). */
  url: string;
}

/** `.linkrow` do protótipo: rota interna na mesma aba; link externo em nova aba; `mailto:` no mesmo contexto. */
export function LinkRow({ icon, label, meta, url }: LinkRowProps) {
  const content = (
    <>
      <IconSquare icon={icon} small />
      {meta ? (
        <span className="linkrow__t">
          <span className="label">{label}</span>
          <span className="mono subtle">{meta}</span>
        </span>
      ) : (
        <span className="linkrow__t label">{label}</span>
      )}
    </>
  );

  if (url.startsWith("/")) {
    return (
      <Link className="linkrow" to={url}>
        {content}
      </Link>
    );
  }

  const external = !url.startsWith("mailto:");
  return (
    <a
      className="linkrow"
      href={url}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {content}
      {external && <Icon name="external" size={16} className="subtle" />}
      {external && <span className="sr-only">(abre em nova aba)</span>}
    </a>
  );
}
