import { describe, expect, it } from "vitest";
import { ALL, MAX_FILTER_CHIPS, applyFilter, techFilters } from "@/features/projects/filters";

const p = (id: string, technologies: string[]) => ({ id, technologies });

describe("techFilters", () => {
  it('"Todos" + tecnologias distintas na ordem de aparição', () => {
    const list = [p("1", ["Airflow", "Postgres"]), p("2", ["AWS", "Airflow"]), p("3", ["dbt"])];
    expect(techFilters(list)).toEqual([ALL, "Airflow", "Postgres", "AWS", "dbt"]);
  });

  it("sem diferenciar maiúsculas, mantém a primeira grafia", () => {
    expect(techFilters([p("1", ["Python"]), p("2", ["python", "SQL"])])).toEqual([ALL, "Python", "SQL"]);
  });

  it("no máximo 10 chips, incluindo Todos", () => {
    const many = [p("1", Array.from({ length: 15 }, (_, i) => `T${i}`))];
    const chips = techFilters(many);
    expect(MAX_FILTER_CHIPS).toBe(10);
    expect(chips).toHaveLength(10);
    expect(chips[0]).toBe(ALL);
    expect(chips[9]).toBe("T8");
  });

  it("sem projetos ou sem stack, só Todos", () => {
    expect(techFilters([])).toEqual([ALL]);
    expect(techFilters([p("1", [])])).toEqual([ALL]);
  });
});

describe("applyFilter", () => {
  const list = [p("1", ["Airflow", "Postgres"]), p("2", ["AWS"]), p("3", ["airflow"])];

  it("Todos devolve a lista completa, na mesma ordem", () => {
    expect(applyFilter(list, ALL)).toEqual({ active: ALL, projects: list });
  });

  it("filtra pela tecnologia sem diferenciar maiúsculas", () => {
    const r = applyFilter(list, "Airflow");
    expect(r.active).toBe("Airflow");
    expect(r.projects.map((x) => x.id)).toEqual(["1", "3"]);
  });

  it("volta para Todos quando o filtro ativo não tem projetos (FR-012)", () => {
    expect(applyFilter(list, "Kafka")).toEqual({ active: ALL, projects: list });
  });
});
