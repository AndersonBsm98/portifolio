import { useRef, type KeyboardEvent } from "react";
import type { ProjectIcon } from "@/api/types";
import { Icon, PROJECT_ICONS } from "@/components/ui/Icon";
import "./IconPicker.css";

/** Nomes acessíveis dos 10 ícones aceitos pelo backend. */
export const ICON_LABELS: Record<ProjectIcon, string> = {
  layers: "Camadas",
  network: "Rede",
  bar: "Gráfico de barras",
  database: "Banco de dados",
  cloud: "Nuvem",
  code: "Código",
  parking: "Estacionamento",
  book: "Livro",
  rocket: "Foguete",
  film: "Filme",
};

export interface IconPickerProps {
  id: string;
  value: ProjectIcon;
  onChange: (icon: ProjectIcon) => void;
  /** id do rótulo visível do grupo. */
  labelledBy: string;
}

/** Grupo de rádio com os 10 ícones (FR-032): setas mudam a seleção, Tab entra e sai do grupo. */
export function IconPicker({ id, value, onChange, labelledBy }: IconPickerProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const icons = PROJECT_ICONS as readonly ProjectIcon[];
  const current = Math.max(0, icons.indexOf(value));

  const move = (delta: number) => {
    const next = (current + delta + icons.length) % icons.length;
    const icon = icons[next];
    if (!icon) return;
    onChange(icon);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(-current);
    } else if (e.key === "End") {
      e.preventDefault();
      move(icons.length - 1 - current);
    }
  };

  return (
    <div id={id} className="iconpick" role="radiogroup" aria-labelledby={labelledBy} onKeyDown={onKeyDown}>
      {icons.map((icon, i) => {
        const checked = icon === value;
        return (
          <button
            key={icon}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={ICON_LABELS[icon]}
            title={ICON_LABELS[icon]}
            tabIndex={checked ? 0 : -1}
            className={checked ? "iconpick__opt is-on" : "iconpick__opt"}
            onClick={() => onChange(icon)}
          >
            <Icon name={icon} size={22} />
          </button>
        );
      })}
    </div>
  );
}
