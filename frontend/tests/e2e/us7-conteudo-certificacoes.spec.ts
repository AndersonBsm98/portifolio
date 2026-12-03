/**
 * US5 — Certificações reais (spec.md US5; data-model.md "Certificação"; tasks.md T030).
 * Arquivo próprio em vez de `us7-conteudo.spec.ts` para evitar conflito.
 */
import { expect, test } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "roda contra o servidor em modo mock");

const CERTS = [
  {
    name: "Databricks Certified Data Engineer Associate",
    type: "Certificação profissional",
    issued: "jul. 2026",
    url: "https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm",
  },
  {
    name: "Databricks SQL Analytics Knowledge Badge",
    type: "Knowledge Badge",
    issued: "mai. 2026",
    url: "https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb",
  },
];

const ABSENT = ["Exemplos — substitua pelas suas.", "AWS Certified", "Google Cloud", "dbt Fundamentals"];

test.describe("Certificações", () => {
  test("2 cards com nome, tipo, data e link da credencial", async ({ page }) => {
    await page.goto("/certificacoes");
    const cards = page.locator("article.pcard");
    await expect(cards).toHaveCount(2);
    for (const [i, c] of CERTS.entries()) {
      const card = cards.nth(i);
      await expect(card.locator("h2")).toHaveText(c.name);
      await expect(card).toContainText("Databricks");
      await expect(card).toContainText(c.type);
      await expect(card.locator(".mono")).toHaveText(c.issued);
      const link = card.getByRole("link", { name: /Ver credencial/ });
      await expect(link).toHaveAttribute("href", c.url);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  test("visitante não vê ações; vazio e erro têm estado próprio", async ({ page }) => {
    await page.goto("/certificacoes");
    await expect(page.locator("article.pcard")).toHaveCount(2);
    await expect(page.locator("main").getByRole("button", { name: /Adicionar|Editar|Excluir/ })).toHaveCount(0);
    await page.goto("/certificacoes?mock=vazio");
    await expect(page.getByText("Nenhuma certificação cadastrada.")).toBeVisible();
    await page.goto("/certificacoes?mock=erro");
    await expect(page.getByRole("alert")).toContainText("Não foi possível carregar as certificações.");
    await expect(page.locator("article.pcard")).toHaveCount(0);
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  });

  test("sem link não há 'Ver credencial'; nome longo não rola em 320 px", async ({ page }) => {
    const item = { id: "x", name: "N".repeat(120), issued: "2026-01", credential_url: null, issuer: null, type: null };
    await page.addInitScript(
      (v) => window.localStorage.setItem("nocturne:mock-certifications:padrao", v),
      JSON.stringify([item]),
    );
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/certificacoes");
    await expect(page.locator("article.pcard")).toContainText("jan. 2026");
    await expect(page.getByRole("link", { name: /Ver credencial/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("sem textos de exemplo", async ({ page }) => {
    await page.goto("/certificacoes");
    await expect(page.locator("article.pcard").first()).toBeVisible();
    const main = page.locator("main");
    for (const term of ABSENT) await expect(main).not.toContainText(term);
  });

  test("sem rolagem horizontal em 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/certificacoes");
    await expect(page.locator("article.pcard").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
