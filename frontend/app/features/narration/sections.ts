/**
 * Seções de nível 2 da apresentação técnica (FR-019, FR-022; research §6).
 * A ocultação de "Pontos a confirmar" acontece antes da renderização e não altera o texto salvo.
 */

export interface Section {
  /** Texto do título `## …`; `null` para o trecho antes do primeiro título. */
  heading: string | null;
  /** Markdown da seção, com o próprio título e as linhas em branco que o seguem. */
  markdown: string;
}

const H2 = /^ {0,3}##[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Divide o Markdown por títulos `##` (fora de blocos de código). Juntar as seções devolve o texto. */
export function splitSections(md: string): Section[] {
  if (!md.trim()) return [];
  const lines = md.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const sections: Section[] = [];
  let current: Section = { heading: null, markdown: "" };
  let fence: string | null = null;

  for (const line of lines) {
    const bare = line.replace(/\r?\n$/, "");
    const f = FENCE.exec(bare);
    if (f) {
      const marker = f[1] ?? "";
      if (fence === null) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
    } else if (fence === null) {
      const h = H2.exec(bare);
      if (h) {
        if (current.markdown !== "") sections.push(current);
        current = { heading: (h[1] ?? "").trim(), markdown: "" };
      }
    }
    current.markdown += line;
  }
  sections.push(current);
  return sections;
}

/** Normaliza para comparar títulos: sem acento, minúsculas, espaços únicos, sem pontuação final. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s:.\-–—]+$/, "")
    .trim();
}

const OPEN_POINTS = "pontos a confirmar";

/** `true` se a seção é "Pontos a confirmar". */
export function isOpenPoints(section: Section): boolean {
  return section.heading !== null && normalize(section.heading) === OPEN_POINTS;
}

/** Remove a seção "## Pontos a confirmar" (até o próximo `##` ou o fim). Visão pública (FR-022). */
export function hideOpenPoints(md: string): string {
  const sections = splitSections(md);
  const kept = sections.filter((s) => !isOpenPoints(s));
  if (kept.length === sections.length) return md;
  return kept
    .map((s) => s.markdown)
    .join("")
    .trimEnd();
}

/** Resumo inicial: a primeira seção com conteúdo (FR-019). */
export function summarySection(md: string): string {
  const first = splitSections(md).find((s) => s.markdown.trim() !== "");
  return first ? first.markdown.trim() : "";
}
