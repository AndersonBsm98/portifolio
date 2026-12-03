import { forwardRef } from "react";
import { IconButton } from "@/components/ui/IconButton";
import "./Logo.css";
import "./MobileBar.css";

export interface MobileBarProps {
  /** Menu sobreposto aberto (`aria-expanded`). */
  menuOpen: boolean;
  onMenu: () => void;
  /** id da sidebar controlada pelo botão. */
  controls: string;
}

/** Barra móvel do protótipo: botão de menu, monograma e um espaçador. */
export const MobileBar = forwardRef<HTMLButtonElement, MobileBarProps>(function MobileBar(
  { menuOpen, onMenu, controls },
  ref,
) {
  return (
    <header className="mbar">
      <IconButton
        ref={ref}
        icon="menu"
        iconSize={22}
        label="Abrir menu"
        aria-expanded={menuOpen}
        aria-controls={controls}
        onClick={onMenu}
      />
      <span className="logo__am sm" aria-hidden="true">
        AM
      </span>
      <span />
    </header>
  );
});
