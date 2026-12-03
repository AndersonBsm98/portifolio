/**
 * US7 (feature 003) — conteúdo da Home (spec.md US1; tasks.md T003; research R5–R7).
 * Modo mock. Arquivo próprio da Home para não conflitar com os blocos das outras telas.
 */
import { expect, test } from "@playwright/test";
import { VIEWPORTS } from "../viewports";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "conteúdo validado no modo mock");

const HERO_LEAD =
  "Uno engenharia de dados e engenharia de software para arquitetar soluções escaláveis, construir pipelines eficientes e transformar desafios de negócio em tecnologia, com foco em qualidade e boas práticas.";

const COMPETENCIES = [
  "Engenharia e modelagem de dados",
  "Bancos de dados",
  "Cloud Computing — Azure",
  "Arquitetura de software",
  "Qualidade e testes de software",
  "Escalabilidade de soluções",
];

test.describe("Home", () => {
  test.use({ viewport: VIEWPORTS["1440x900"] });

  test("descrição do hero com o texto exato e em até 3 linhas a 1440×900", async ({ page }) => {
    await page.goto("/");
    const lead = page.locator(".hero .lead");
    await expect(lead).toHaveText(HERO_LEAD);
    await page.evaluate(() => document.fonts.ready);
    const lines = await lead.evaluate((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      return el.getBoundingClientRect().height / lh;
    });
    expect(lines).toBeLessThanOrEqual(3);
  });

  test("título: o '•' fecha a primeira linha a 1440 px", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const [bulletTop, secondTop] = await page.locator(".hero-role").evaluate((el) => {
      const node = el.firstChild as Text;
      const text = node.textContent ?? "";
      const top = (start: number, end: number) => {
        const r = document.createRange();
        r.setStart(node, start);
        r.setEnd(node, end);
        return r.getClientRects()[0]?.top ?? Number.NaN;
      };
      const bullet = text.indexOf("•");
      const second = text.indexOf("Engenheiro de Software");
      return [top(bullet, bullet + 1), top(second, second + 1)];
    });
    expect(secondTop).toBeGreaterThan(bulletTop);
  });

  test("competências na ordem do data-model, em 3 colunas", async ({ page }) => {
    await page.goto("/");
    const items = page.locator(".comp__item");
    await expect(items).toHaveText(COMPETENCIES);
    const tops = await items.evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetTop));
    const [t0, t1, t2, t3, , t5] = tops as [number, number, number, number, number, number];
    expect(t0).toBe(t2);
    expect(t1).toBe(t2);
    expect(t3).toBeGreaterThan(t2);
    expect(t3).toBe(t5);
  });

  test("meta description cita Engenheiro de Software", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Engenheiro de Software/);
  });
});
