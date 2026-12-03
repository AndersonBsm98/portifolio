/**
 * US4 — Habilidades atualizadas (spec.md US4; data-model.md "Grupo de habilidades";
 * tasks.md T027). Arquivo próprio em vez de `us7-conteudo.spec.ts` para evitar conflito.
 */
import { expect, test } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "roda contra o servidor em modo mock");

const GROUPS: [string, string[]][] = [
  ["Linguagens de programação", ["Python", "SQL", "Java"]],
  ["Orquestração e transformação de dados", ["Databricks", "Apache Airflow"]],
  ["Business Intelligence e visualização de dados", ["Power BI", "Tableau"]],
  ["Cloud Computing", ["Microsoft Azure", "Amazon Web Services (AWS)"]],
  ["Processamento de dados", ["Apache Spark"]],
  ["Bancos de dados", ["PostgreSQL", "SQLite"]],
  [
    "Engenharia de software",
    ["Arquitetura de software", "Boas práticas de desenvolvimento", "Testes de software", "Escalabilidade"],
  ],
];

const ABSENT = ["Observabilidade", "Grafana", "Great Expectations", "TypeScript", "dbt", "S3", "Glue", "GCP"];

/**
 * Correspondência de palavra inteira, para não pegar "S3" ou "dbt" dentro de outra palavra.
 * Os termos de ABSENT são texto simples (sem metacaracteres de regex).
 */
const wholeWord = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${term}(?![\\p{L}\\p{N}])`, "u");

test.describe("Habilidades", () => {
  test("7 painéis na ordem, com os chips do data-model", async ({ page }) => {
    await page.goto("/habilidades");
    const panels = page.locator(".skills > *");
    await expect(panels.locator("h2")).toHaveText(GROUPS.map(([name]) => name));
    for (const [i, [, items]] of GROUPS.entries()) {
      await expect(panels.nth(i).locator(".chip")).toHaveText(items);
    }
  });

  test("sem itens antigos ou fora do perfil", async ({ page }) => {
    await page.goto("/habilidades");
    await expect(page.locator("main h2").first()).toBeVisible();
    const text = await page.locator("main").innerText();
    for (const term of ABSENT) {
      expect(text, `não deveria conter "${term}"`).not.toMatch(wholeWord(term));
    }
  });

  test("sem rolagem horizontal em 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/habilidades");
    await expect(page.locator("main h2").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
