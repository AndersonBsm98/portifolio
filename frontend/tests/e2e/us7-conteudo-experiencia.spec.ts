/**
 * US3 — Experiência real em dois blocos (spec.md US3, FR-013..FR-019; tasks.md T020).
 * Conteúdo vem de app/content/experience.json; roda no modo mock como as demais.
 */
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "valida o conteúdo estático no modo mock");

const block = (page: Page, name: string) => page.getByRole("region", { name });

test.describe("Experiência", () => {
  test("dois blocos na ordem: Experiência profissional e Formação, sem certificações", async ({ page }) => {
    await page.goto("/experiencia");
    await expect(page.locator("main h2.section-title")).toHaveText(["Experiência profissional", "Formação"]);
    await expect(block(page, "Experiência profissional")).toBeVisible();
    await expect(block(page, "Formação")).toBeVisible();
  });

  test("bloco profissional: um item atual na INFO4", async ({ page }) => {
    await page.goto("/experiencia");
    const items = block(page, "Experiência profissional").locator(".tl > li");
    await expect(items).toHaveCount(1);
    const cur = items.first();
    await expect(cur).toContainText("Engenheiro de Dados");
    await expect(cur).toContainText("INFO4");
    await expect(cur).toContainText("set. 2025 — atual");
    await expect(cur).toHaveClass(/is-cur/);
    await expect(cur.locator(".sr-only")).toHaveText("(posição atual)");
    await expect(cur.getByRole("heading", { level: 3 })).toContainText("Engenheiro de Dados");
  });

  test("bloco Formação: UNOPAR, Serratec, Inglês, sem item atual", async ({ page }) => {
    await page.goto("/experiencia");
    const items = block(page, "Formação").locator(".tl > li");
    await expect(items).toHaveCount(3);
    await expect(items.locator("h3.tl__title")).toHaveText([/UNOPAR/, /Serratec/, /Inglês/]);
    await expect(items.locator(".mono.subtle")).toHaveText([
      "set. 2026 — cursando",
      "jan. 2025 — ago. 2025 · 8 meses · Petrópolis, RJ",
      "Em andamento",
    ]);
    await expect(block(page, "Formação").locator(".is-cur")).toHaveCount(0);
  });

  test("visitante não vê ações; proprietário adiciona e exclui uma formação", async ({ page }) => {
    await page.goto("/experiencia");
    const items = block(page, "Formação").locator(".tl > li");
    await expect(items).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Adicionar", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Excluir / })).toHaveCount(0);

    await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
    const login = page.getByRole("dialog", { name: "Entrar no estúdio" });
    await login.getByLabel("Usuário").fill("dev");
    await login.getByLabel("Senha").fill("dev-nocturne");
    await login.getByRole("button", { name: "Entrar" }).click();

    await page.getByRole("button", { name: "Adicionar", exact: true }).click();
    const d = page.getByRole("dialog", { name: "Adicionar à trajetória" });
    await expect(d.getByLabel("Categoria").locator("option")).toHaveText(["Experiência profissional", "Formação"]);
    await d.getByLabel("Categoria").selectOption("education");
    await d.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(d.getByText("Campo obrigatório.")).toHaveCount(4);
    await d.getByLabel("Curso").fill("Pós em Dados");
    await d.getByLabel("Instituição").fill("UNOPAR");
    await d.getByLabel("Período").fill("2027");
    await d.getByLabel("Resumo").fill("Em andamento.");
    await d.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(d).toHaveCount(0);
    await page.reload();
    await expect(items.first()).toContainText("Pós em Dados");
    await page.getByRole("button", { name: "Excluir Pós em Dados" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
    await expect(items).toHaveCount(3);
    await page.reload();
    await expect(items).toHaveCount(3);
  });

  test("servidor fora do ar: mostra o conteúdo salvo no site", async ({ page }) => {
    await page.goto("/experiencia?mock=erro");
    await expect(block(page, "Formação").locator(".tl > li")).toHaveCount(3);
  });

  test("sem textos provisórios", async ({ page }) => {
    await page.goto("/experiencia");
    const main = page.locator("main");
    await expect(main).toContainText("Engenheiro de Dados");
    for (const t of ["Empresa atual", "Empresa anterior", "Faculdade", "Sistemas de Informação"]) {
      await expect(main).not.toContainText(t);
    }
  });

  test("sem rolagem horizontal em 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/experiencia");
    await expect(block(page, "Formação")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
