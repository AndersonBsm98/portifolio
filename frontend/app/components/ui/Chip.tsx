import type { ReactNode } from "react";
import { Icon } from "./Icon";
import "./Chip.css";

/** Lista `.chips` (ul). Itens com `Chip` dentro de `<li>` ou `as="li"`. */
export function Chips({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={className ? `chips ${className}` : "chips"}>{children}</ul>;
}

type StaticChip = { variant?: "static"; as?: "li" | "span"; children: ReactNode; className?: string };
type ButtonChip = {
  variant: "btn";
  /** Estado ativo (`.is-on` + `aria-pressed`). */
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
};
type RemovableChip = {
  variant: "removable";
  as?: "li" | "span";
  /** Texto do chip (também usado no rótulo "Remover {label}"). */
  label: string;
  onRemove: () => void;
  className?: string;
};

export type ChipProps = StaticChip | ButtonChip | RemovableChip;

export function Chip(props: ChipProps) {
  if (props.variant === "btn") {
    const cls = ["chip", "chip--btn", props.on && "is-on", props.className].filter(Boolean).join(" ");
    return (
      <button type="button" className={cls} aria-pressed={props.on} onClick={props.onClick}>
        {props.children}
      </button>
    );
  }
  if (props.variant === "removable") {
    const Tag = props.as ?? "li";
    return (
      <Tag className={["chip", "chip--removable", props.className].filter(Boolean).join(" ")}>
        <span>{props.label}</span>
        <button type="button" className="chip__x" aria-label={`Remover ${props.label}`} onClick={props.onRemove}>
          <Icon name="x" size={14} />
        </button>
      </Tag>
    );
  }
  const Tag = props.as ?? "li";
  return <Tag className={props.className ? `chip ${props.className}` : "chip"}>{props.children}</Tag>;
}
