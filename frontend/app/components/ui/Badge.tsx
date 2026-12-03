import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import "./Badge.css";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "spark";

export interface BadgeProps {
  tone?: BadgeTone;
  /** Ícone de 13 px antes do texto (como no protótipo). */
  icon?: IconName;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = "neutral", icon, className, children }: BadgeProps) {
  const cls = ["badge", `badge--${tone}`, className].filter(Boolean).join(" ");
  return (
    <span className={cls}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}
