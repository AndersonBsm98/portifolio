import { describe, expect, it } from "vitest";
import { hideOpenPoints, splitSections, summarySection } from "@/features/narration/sections";

const TEXT = `## Visão geral
Painel de ocupação.

## Pontos a confirmar
- Confirmar o volume diário.
- Validar a fonte.

## Como funciona
Airflow → Postgres.`;

describe("splitSections", () => {
  it("divide por títulos de nível 2, mantendo cada título com seu corpo", () => {
    const s = splitSections(TEXT);
    expect(s.map((x) => x.heading)).toEqual(["Visão geral", "Pontos a confirmar", "Como funciona"]);
    // A linha em branco antes do próximo título fica com a seção (juntar devolve o texto).
    expect(s[0]?.markdown).toBe("## Visão geral\nPainel de ocupação.\n\n");
    expect(s[2]?.markdown).toBe("## Como funciona\nAirflow → Postgres.");
  });

  it("texto antes do primeiro ## vira uma seção sem título", () => {
    const s = splitSections("Introdução.\n\n## A\nCorpo");
    expect(s.map((x) => x.heading)).toEqual([null, "A"]);
  });

  it("não divide em ### nem em ## dentro de bloco de código", () => {
    const md = "## A\n### sub\n```\n## não é título\n```\n## B\nfim";
    expect(splitSections(md).map((x) => x.heading)).toEqual(["A", "B"]);
  });

  it("texto vazio → nenhuma seção", () => {
    expect(splitSections("")).toEqual([]);
    expect(splitSections("   \n")).toEqual([]);
  });

  it("juntar as seções devolve o texto original", () => {
    expect(splitSections(TEXT).map((x) => x.markdown).join("")).toBe(TEXT);
  });
});

describe("hideOpenPoints (FR-022)", () => {
  it("remove só a seção 'Pontos a confirmar', até o próximo ##", () => {
    expect(hideOpenPoints(TEXT)).toBe(`## Visão geral
Painel de ocupação.

## Como funciona
Airflow → Postgres.`);
  });

  it("remove até o fim quando é a última seção", () => {
    // Sem espaços sobrando no fim depois da remoção.
    expect(hideOpenPoints("## A\nx\n\n## Pontos a confirmar\n- y")).toBe("## A\nx");
  });

  it("compara sem diferenciar maiúsculas, acentos e espaços extras", () => {
    expect(hideOpenPoints("## A\nx\n## PONTOS A  CONFIRMAR:\n- y\n## B\nz")).toBe("## A\nx\n## B\nz");
    expect(hideOpenPoints("## A\nx\n## pontos à confirmar\n- y")).toBe("## A\nx");
  });

  it("não remove ### nem títulos parecidos", () => {
    const md = "## A\n### Pontos a confirmar\n- fica\n## Pontos a confirmar depois\n- fica também";
    expect(hideOpenPoints(md)).toBe(md);
  });

  it("sem a seção, devolve o texto igual", () => {
    expect(hideOpenPoints("## A\nx")).toBe("## A\nx");
  });
});

describe("summarySection", () => {
  it("devolve a primeira seção", () => {
    expect(summarySection(TEXT)).toBe("## Visão geral\nPainel de ocupação.");
  });

  it("ignora preâmbulo vazio e usa o preâmbulo quando há texto", () => {
    expect(summarySection("\n\n## A\nx\n## B\ny")).toBe("## A\nx");
    expect(summarySection("Intro.\n## A\nx")).toBe("Intro.");
  });

  it("texto vazio → string vazia", () => {
    expect(summarySection("")).toBe("");
  });
});
