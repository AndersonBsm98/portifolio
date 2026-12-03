import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Icon, type IconName } from "@/components/ui/Icon";
import { focusableIn, trapTab } from "@/lib/focus";
import "./Logo.css";
import "./Sidebar.css";

/** Itens de navegação do protótipo (NAV), na mesma ordem. */
export const NAV: ReadonlyArray<{ to: string; label: string; icon: IconName }> = [
  { to: "/", label: "Início", icon: "home" },
  { to: "/projetos", label: "Projetos", icon: "layers" },
  { to: "/experiencia", label: "Experiência", icon: "bar" },
  { to: "/habilidades", label: "Habilidades", icon: "code" },
  { to: "/certificacoes", label: "Certificações", icon: "award" },
  { to: "/sobre", label: "Sobre", icon: "user" },
  { to: "/contato", label: "Contato", icon: "mail" },
];

/** Item ativo para um caminho: `/projetos/:id` ativa "Projetos"; desconhecido → nenhum. */
export function activeNav(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return "/";
  const hit = NAV.find((n) => n.to !== "/" && (path === n.to || path.startsWith(`${n.to}/`)));
  return hit ? hit.to : null;
}

export const SIDEBAR_ID = "sidebar";

export interface SidebarProps {
  /** Nome exibido sob o monograma. */
  name: string;
  /** Cargo curto (`.side__role`). */
  role: string;
  /** Links sociais (`<a>` dentro de `.social`), preenchidos a partir do conteúdo (T054). */
  social?: ReactNode;
  /** Bloco do proprietário (`.me`), preenchido na US3. */
  owner?: ReactNode;
  /** Menu sobreposto aberto (≤ 860 px). */
  open: boolean;
  /** Fecha o menu sobreposto (Escape ou clique fora do painel). */
  onClose: () => void;
}

export function Sidebar({ name, role, social, owner, open, onClose }: SidebarProps) {
  const { pathname } = useLocation();
  const active = activeNav(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Menu sobreposto: foco no primeiro item ao abrir e Escape fecha de qualquer lugar.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (panel) (focusableIn(panel).find((el) => el.classList.contains("nav__item")) ?? panel).focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (open && panelRef.current) trapTab(event, panelRef.current);
  };
  // Clique no véu (fora do painel) fecha.
  const onClick = (event: MouseEvent<HTMLElement>) => {
    if (open && event.target === event.currentTarget) onClose();
  };

  return (
    <aside id={SIDEBAR_ID} className={open ? "side is-open" : "side"} onKeyDown={onKeyDown} onClick={onClick}>
      <div className="side__panel" ref={panelRef} tabIndex={-1}>
        <div className="logo" aria-hidden="true">
          <span className="logo__am">AM</span>
          <span className="logo__bar" />
        </div>
        <div className="side__name">{name}</div>
        <div className="side__role">{role}</div>
        <nav className="nav" aria-label="Navegação principal">
          {NAV.map((item) => {
            const isActive = active === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={isActive ? "nav__item is-active" : "nav__item"}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon name={item.icon} size={20} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="side__foot">
          {owner}
          {social && <div className="social">{social}</div>}
        </div>
      </div>
    </aside>
  );
}
