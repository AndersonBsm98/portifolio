import { PageHeader } from "@/components/ui/PageHeader";
import { SectionLink } from "@/components/ui/SectionLink";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";

export interface NotFoundProps {
  /** "Projeto" em /projetos/:id inexistente; "Página" nas demais (FR-005). */
  kind?: "Projeto" | "Página";
}

/** "Não encontrado": rota desconhecida, projeto inexistente ou rascunho sem sessão. */
export function NotFound({ kind = "Página" }: NotFoundProps) {
  usePageMeta({ title: PAGE_TITLES.naoEncontrado, noindex: true });
  return (
    <>
      <PageHeader
        overline={kind}
        title="Não encontrado"
        lead={kind === "Projeto" ? "Este projeto não existe ou não está publicado." : "Esta página não existe."}
      />
      <SectionLink to="/" back>
        Voltar ao Início
      </SectionLink>
    </>
  );
}

export default NotFound;
