import type { HTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import "./Panel.css";

type PanelTag = "section" | "div" | "article" | "form" | "aside";

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: PanelTag;
  /** `.col`: coluna com gap de 16 px. */
  col?: boolean;
  children?: ReactNode;
}

/** `.panel` do protótipo. Variantes de envio (`upload`, `upload--empty`) entram por `className`. */
export function Panel({ as = "section", col = false, className, children, ...rest }: PanelProps) {
  const Tag = as;
  const cls = ["panel", col && "col", className].filter(Boolean).join(" ");
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}

/** `.sq` (56 px) ou `.sq--sm` (36 px) com um ícone. */
export function IconSquare({ icon, small = false, size }: { icon: IconName; small?: boolean; size?: number }) {
  return (
    <span className={small ? "sq sq--sm" : "sq"}>
      <Icon name={icon} size={size ?? (small ? 18 : 24)} />
    </span>
  );
}
