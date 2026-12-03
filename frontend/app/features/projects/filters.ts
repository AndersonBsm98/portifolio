/** Filtros por tecnologia da página Projetos (FR-012). Regras puras, testadas em filters.test.ts. */

export const ALL = "Todos";
/** Como no protótipo: no máximo 10 chips, incluindo "Todos". */
export const MAX_FILTER_CHIPS = 10;

interface WithTechnologies {
  technologies: string[];
}

const key = (tech: string) => tech.trim().toLocaleLowerCase("pt-BR");

/** "Todos" + tecnologias distintas (sem diferenciar maiúsculas), na ordem de aparição. */
export function techFilters(projects: readonly WithTechnologies[]): string[] {
  const seen = new Set<string>();
  const out = [ALL];
  for (const p of projects) {
    for (const tech of p.technologies) {
      const k = key(tech);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(tech.trim());
      if (out.length >= MAX_FILTER_CHIPS) return out;
    }
  }
  return out;
}

/** Aplica o filtro; se ele não tiver projetos, volta para "Todos". */
export function applyFilter<T extends WithTechnologies>(
  projects: readonly T[],
  active: string,
): { active: string; projects: T[] } {
  if (active === ALL) return { active: ALL, projects: [...projects] };
  const k = key(active);
  const hit = projects.filter((p) => p.technologies.some((t) => key(t) === k));
  return hit.length > 0 ? { active, projects: hit } : { active: ALL, projects: [...projects] };
}
