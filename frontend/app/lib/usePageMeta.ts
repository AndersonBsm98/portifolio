import { useEffect } from "react";

/** Nome usado nos títulos de aba (contracts/routes.md §1). */
export const SITE_OWNER = "Anderson Martins";

/** Títulos de aba fixos por rota (contracts/routes.md §1). */
export const PAGE_TITLES = {
  inicio: `${SITE_OWNER} — Portfólio`,
  projetos: `Projetos — ${SITE_OWNER}`,
  experiencia: `Experiência — ${SITE_OWNER}`,
  habilidades: `Habilidades — ${SITE_OWNER}`,
  certificacoes: `Certificações — ${SITE_OWNER}`,
  sobre: `Sobre — ${SITE_OWNER}`,
  contato: `Contato — ${SITE_OWNER}`,
  naoEncontrado: `Não encontrado — ${SITE_OWNER}`,
} as const;

/** Título de aba de um projeto: "{título} — Anderson Martins". */
export function projectTitle(title: string): string {
  return `${title} — ${SITE_OWNER}`;
}

export interface PageMeta {
  /** Título completo da aba (use `PAGE_TITLES` ou `projectTitle`). */
  title: string;
  /** `meta description`; sem valor, volta à descrição do site (index.html). */
  description?: string;
  /** Insere `meta robots=noindex` (rascunhos e "Não encontrado"). */
  noindex?: boolean;
}

function metaByName(name: string): HTMLMetaElement | null {
  return document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
}

/** Descrição do site escrita no index.html, lida uma vez para poder ser restaurada. */
let siteDescription: string | null = null;
function defaultDescription(): string {
  if (siteDescription === null) siteDescription = metaByName("description")?.getAttribute("content") ?? "";
  return siteDescription;
}

function setDescription(text: string) {
  let meta = metaByName("description");
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "description");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", text);
}

/** Marca usada para remover só o `meta robots` que este hook inseriu. */
const ROBOTS_ATTR = "data-page-meta";

/**
 * Define `document.title`, `meta description` e (opcionalmente) `meta robots=noindex` da página.
 * Ao desmontar, remove o `noindex` inserido; a próxima página define o próprio título.
 */
export function usePageMeta({ title, description, noindex = false }: PageMeta): void {
  useEffect(() => {
    const fallback = defaultDescription();
    document.title = title;
    setDescription(description?.trim() ? description : fallback);
  }, [title, description]);

  useEffect(() => {
    if (!noindex) return;
    // Um único `meta robots` mesmo quando duas camadas pedem noindex (ex.: projeto → "Não encontrado").
    let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="robots"][${ROBOTS_ATTR}]`);
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      meta.setAttribute("content", "noindex");
      meta.setAttribute(ROBOTS_ATTR, "0");
      document.head.appendChild(meta);
    }
    meta.setAttribute(ROBOTS_ATTR, String(Number(meta.getAttribute(ROBOTS_ATTR) || 0) + 1));
    const el = meta;
    return () => {
      const left = Number(el.getAttribute(ROBOTS_ATTR) || 1) - 1;
      if (left <= 0) el.remove();
      else el.setAttribute(ROBOTS_ATTR, String(left));
    };
  }, [noindex]);
}
