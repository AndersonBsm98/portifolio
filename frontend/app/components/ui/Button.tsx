import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "./Icon";
import "./Button.css";

export type ButtonVariant = "primary" | "outline" | "ghost" | "danger" | "spark";

interface BaseProps {
  variant?: ButtonVariant;
  /** `sm` = `.btn--sm`. */
  size?: "md" | "sm";
  /** `.btn--block` (largura total). */
  block?: boolean;
  /** Ícone à esquerda do texto. Em `spark`, o padrão é `zap`. */
  icon?: IconName;
  iconSize?: number;
  /** Spinner no lugar do ícone, botão desabilitado e `aria-busy`. */
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

type AsButton = BaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof BaseProps> & { to?: undefined };

type AsLink = BaseProps & {
  /** Destino interno: renderiza o link do roteador (`<a>`) com as mesmas classes. */
  to: string;
  "aria-label"?: string;
  onClick?: () => void;
};

export type ButtonProps = AsButton | AsLink;

export function buttonClass({
  variant = "primary",
  size = "md",
  block = false,
  className,
}: Pick<BaseProps, "variant" | "size" | "block" | "className">): string {
  const v = variant === "spark" ? "btn--primary btn--spark" : `btn--${variant}`;
  return ["btn", v, size === "sm" && "btn--sm", block && "btn--block", className].filter(Boolean).join(" ");
}

export function Button(props: ButtonProps) {
  const { variant = "primary", size = "md", block, icon, iconSize, loading = false, className, children } = props;
  const cls = buttonClass({ variant, size, block, className });
  const iconName = icon ?? (variant === "spark" ? "zap" : undefined);
  const px = iconSize ?? (size === "sm" ? 16 : 20);
  const content = (
    <>
      {loading ? <span className="spin" aria-hidden="true" /> : iconName ? <Icon name={iconName} size={px} /> : null}
      {children != null && children !== false && <span>{children}</span>}
    </>
  );

  if (props.to !== undefined) {
    return (
      <Link to={props.to} className={cls} aria-label={props["aria-label"]} onClick={props.onClick}>
        {content}
      </Link>
    );
  }

  const {
    variant: _v,
    size: _s,
    block: _b,
    icon: _i,
    iconSize: _is,
    loading: _l,
    className: _c,
    children: _ch,
    to: _to,
    type = "button",
    disabled,
    ...rest
  } = props;
  return (
    <button
      {...rest}
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {content}
    </button>
  );
}
