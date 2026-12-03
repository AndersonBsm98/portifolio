/**
 * US6 — Redes profissionais reais na barra lateral, em Sobre e em Contato
 * (spec.md US6; tasks.md T036). Modo mock.
 */
import { expect, test } from "@playwright/test";
import { VIEWPORTS } from "../viewports";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "usa o conteúdo estático com a API mock");

const LINKEDIN = "https://www.linkedin.com/in/andersonbsmartins/";
const GITHUB = "https://github.com/AndersonBsm98";
const EMAIL = "mailto:andersonmxrtins@gmail.com";

test.describe("Redes profissionais", () => {
  test("barra lateral (1440 px): exatamente LinkedIn e GitHub", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS["1440x900"]);
    await page.goto("/");
    const links = page.locator(".social a");
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAttribute("aria-label", "LinkedIn");
    await expect(links.nth(0)).toHaveAttribute("href", LINKEDIN);
    await expect(links.nth(1)).toHaveAttribute("aria-label", "GitHub");
    await expect(links.nth(1)).toHaveAttribute("href", GITHUB);
    for (const a of await links.all()) {
      await expect(a).toBeVisible();
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", /noopener/);
    }
  });

  test("Sobre: trajetória, formação e repositórios", async ({ page }) => {
    await page.goto("/sobre");
    const rows = page.locator(".linkrow");
    await expect(rows).toHaveCount(3);

    const trajetoria = rows.filter({ hasText: "Trajetória profissional" });
    await expect(trajetoria).toHaveAttribute("href", LINKEDIN);
    await expect(trajetoria).toContainText("linkedin.com/in/andersonbsmartins");
    await expect(trajetoria).toHaveAttribute("target", "_blank");

    const repos = rows.filter({ hasText: "Repositórios" });
    await expect(repos).toHaveAttribute("href", GITHUB);
    await expect(repos).toContainText("github.com/AndersonBsm98");
    await expect(repos).toHaveAttribute("target", "_blank");

    const formacao = rows.filter({ hasText: "Formação · UNOPAR" });
    await expect(formacao).toContainText("Engenharia de Software · cursando");
    await expect(formacao).toHaveAttribute("href", "/experiencia");
    await expect(formacao).not.toHaveAttribute("target");
    await expect(formacao).not.toContainText("abre em nova aba");
    await expect(formacao.locator("svg")).toHaveCount(1); // só o ícone do quadrado, sem `external`
  });

  test("Sobre: Formação navega para /experiencia sem recarregar e mostra foco visível", async ({ page }) => {
    await page.goto("/sobre");
    const formacao = page.locator(".linkrow", { hasText: "Formação · UNOPAR" });
    await expect(formacao).toBeVisible();

    // Foco visível pelo teclado.
    await formacao.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(formacao).toBeFocused();
    expect(await formacao.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    const outline = await formacao.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");

    // Navegação do roteador: o estado da janela sobrevive ao clique.
    await page.evaluate(() => ((window as unknown as { __marker?: number }).__marker = 1));
    await formacao.click();
    await expect(page).toHaveURL(/\/experiencia$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test("Contato: LinkedIn, GitHub e e-mail", async ({ page }) => {
    await page.goto("/contato");
    const rows = page.locator(".linkrow");
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: "LinkedIn" })).toHaveAttribute("href", LINKEDIN);
    await expect(rows.filter({ hasText: "GitHub" })).toHaveAttribute("href", GITHUB);
    const email = rows.filter({ hasText: "E-mail" });
    await expect(email).toHaveAttribute("href", EMAIL);
    await expect(email).not.toHaveAttribute("target");
  });

  test("nenhuma página (Início, Sobre, Contato) aponta para example.com", async ({ page }) => {
    for (const path of ["/", "/sobre", "/contato"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
      expect(hrefs.length, path).toBeGreaterThan(0);
      expect(hrefs.filter((h) => h.includes("example.com")), path).toEqual([]);
    }
  });
});
