import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { Route, Routes } from "react-router";
import { Corner } from "@/components/layout/Corner";
import { MobileBar } from "@/components/layout/MobileBar";
import { Sidebar, SIDEBAR_ID } from "@/components/layout/Sidebar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { profile, social, type SocialKind } from "@/content";
import { CornerContent, OwnerBlock } from "@/features/auth/StudioChrome";
import { useRouteChange } from "@/lib/useRouteChange";
import "./App.css";

// Páginas carregadas sob demanda (contracts/routes.md §1).
const Inicio = lazy(() => import("@/routes/inicio"));
const Projetos = lazy(() => import("@/routes/projetos"));
const Projeto = lazy(() => import("@/routes/projeto"));
const Experiencia = lazy(() => import("@/routes/experiencia"));
const Habilidades = lazy(() => import("@/routes/habilidades"));
const Certificacoes = lazy(() => import("@/routes/certificacoes"));
const Sobre = lazy(() => import("@/routes/sobre"));
const Contato = lazy(() => import("@/routes/contato"));
const NotFound = lazy(() => import("@/routes/not-found"));

const SOCIAL_ICON: Record<SocialKind, IconName> = { linkedin: "linkedin", github: "github", site: "external" };

function SocialLinks() {
  return (
    <>
      {social.map((s) => (
        <a key={s.kind + s.url} href={s.url} aria-label={s.label} target="_blank" rel="noopener noreferrer">
          <Icon name={SOCIAL_ICON[s.kind]} size={22} />
        </a>
      ))}
    </>
  );
}

/** Layout do protótipo: barra móvel, sidebar e `<main>` com o canto superior. */
export function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = useCallback(() => {
    setMenuOpen((open) => {
      // Fechar pelo Escape/véu devolve o foco ao botão de menu.
      if (open) queueMicrotask(() => menuButtonRef.current?.focus());
      return false;
    });
  }, []);

  // Ao navegar, o menu fecha sem devolver o foco ao botão: o foco vai para o <main>.
  useRouteChange(mainRef, () => setMenuOpen(false));

  return (
    <>
      <MobileBar ref={menuButtonRef} menuOpen={menuOpen} onMenu={() => setMenuOpen(true)} controls={SIDEBAR_ID} />
      <Sidebar
        name={profile.name}
        role={profile.sidebarRole}
        social={social.length > 0 ? <SocialLinks /> : undefined}
        owner={<OwnerBlock />}
        open={menuOpen}
        onClose={closeMenu}
      />
      <main className="main" ref={mainRef} tabIndex={-1}>
        <Corner>
          <CornerContent />
        </Corner>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/projetos" element={<Projetos />} />
            <Route path="/projetos/:id" element={<Projeto />} />
            <Route path="/experiencia" element={<Experiencia />} />
            <Route path="/habilidades" element={<Habilidades />} />
            <Route path="/certificacoes" element={<Certificacoes />} />
            <Route path="/sobre" element={<Sobre />} />
            <Route path="/contato" element={<Contato />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}
