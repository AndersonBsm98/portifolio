import type { ReactNode } from "react";
import "./Corner.css";

/**
 * Canto superior do `<main>`: recebe "Entrar" (visitante) ou "Novo projeto" + `UserPill`
 * (proprietário), preenchidos na US3. Sem conteúdo, não renderiza nada.
 */
export function Corner({ children }: { children?: ReactNode }) {
  if (children == null || children === false) return null;
  return <div className="corner">{children}</div>;
}

export interface UserPillProps {
  /** Nome curto exibido (some até 860 px, como no protótipo). */
  name: string;
  avatarSrc: string;
  avatarWidth: number;
  avatarHeight: number;
}

/** `.userpill`: foto + primeiro nome do proprietário. */
export function UserPill({ name, avatarSrc, avatarWidth, avatarHeight }: UserPillProps) {
  return (
    <span className="userpill">
      <img src={avatarSrc} alt="" width={avatarWidth} height={avatarHeight} />
      {name}
    </span>
  );
}
