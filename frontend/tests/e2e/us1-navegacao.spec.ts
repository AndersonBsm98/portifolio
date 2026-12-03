/**
 * US1 — Visitante navega pelo portfólio público (spec.md, cenários 1–9; tasks.md T041).
 * Modo mock. Os cenários de dados (`?mock=vazio|poucos|erro`) só existem no mock.
 */
import { expect, test, type Page } from "@playwright/test";
import { VIEWPORTS } from "../viewports";

const isMock = process.env.E2E_API !== "real";

/** Títulos de aba (contracts/routes.md §1). */
const ROUTES: ReadonlyArray<{ path: string; title: string; h1: string | RegExp }> = [
  { path: "/", title: "Anderson Martins — Portfólio", h1: "Anderson Martins" },
  { path: "/projetos", title: "Projetos — Anderson Martins", h1: "Projetos" },
  { path: "/experiencia", title: "Experiência — Anderson Martins", h1: "Experiência" },
  { path: "/habilidades", title: "Habilidades — Anderson Martins", h1: "Habilidades" },
  { path: "/certificacoes", title: "Certificações — Anderson Martins", h1: "Certificações" },
  { path: "/sobre", title: "Sobre — Anderson Martins", h1: "Quem sou" },
  { path: "/contato", title: "Contato — Anderson Martins", h1: "Vamos conversar" },
];

/** Controles de estúdio que nunca aparecem sem sessão (cenário 9, SC-008). */
const STUDIO = /Novo projeto|Salvar alterações|Publicar|Despublicar|Excluir|Enviar vídeo|Escolher arquivo|Narrar|Gerar áudio|Sair/;

const featuredCards = (page: Page) => page.locator("#featured-title").locator("xpath=../..").locator("a.pcard");
const grid = (page: Page) => page.locator(".grid3 a.pcard");

test.describe("US1 — navegação pública", () => {
  test("1. Início: hero, competências e os 3 primeiros publicados, sem badge", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Anderson Martins" })).toBeVisible();
    // O espaço antes do "•" é inseparável (U+00A0); normaliza para comparar.
    const role = await page.locator(".hero-role").innerText();
    expect(role.replace(/ /g, " ").trim()).toBe("Engenheiro de Dados • Engenheiro de Software");
    await expect(page.getByRole("link", { name: "Ver Projetos" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Baixar Currículo" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Principais competências" })).toBeVisible();
    await expect(page.locator(".comp__item")).toHaveCount(6);

    const cards = featuredCards(page);
    await expect(cards).toHaveCount(3);
    // Mesma ordem que /projetos (a do backend).
    const homeTitles = await cards.locator(".card-title").allInnerTexts();
    await expect(cards.locator(".badge")).toHaveCount(0);

    await page.getByRole("link", { name: "Ver todos" }).click();
    await expect(page).toHaveURL(/\/projetos$/);
    // Espera a página Projetos (não a grade do Início que ainda está saindo) terminar de carregar.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projetos");
    await expect(page.getByRole("group", { name: "Filtrar por tecnologia" })).toBeVisible();
    const allTitles = await grid(page).locator(".card-title").allInnerTexts();
    expect(allTitles.slice(0, 3)).toEqual(homeTitles);
  });

  test("2a. menos de 3 publicados: só os existentes", async ({ page }) => {
    test.skip(!isMock, "cenário de dados do mock");
    await page.goto("/?mock=poucos");
    await expect(featuredCards(page)).toHaveCount(2);
  });

  test("2b. nenhum publicado: estado vazio e 'Ver todos' leva a Projetos", async ({ page }) => {
    test.skip(!isMock, "cenário de dados do mock");
    await page.goto("/?mock=vazio");
    await expect(page.getByText("Os projetos aparecem aqui assim que forem publicados.")).toBeVisible();
    await page.getByRole("link", { name: "Ver todos" }).click();
    await expect(page.getByText("Nenhum projeto publicado ainda. Volte em breve.")).toBeVisible();
  });

  test("2c. falha de carga: mensagem e 'Tentar de novo'", async ({ page }) => {
    test.skip(!isMock, "cenário de dados do mock");
    await page.goto("/projetos?mock=erro");
    await expect(page.getByRole("alert")).toContainText("Não foi possível carregar os projetos.");
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    // As páginas de conteúdo não dependem do backend (NFR-010).
    await page.getByRole("link", { name: "Experiência" }).click();
    await expect(page.locator(".tl li")).not.toHaveCount(0);
  });

  test("3. filtro por tecnologia: Airflow e Todos", async ({ page }) => {
    await page.goto("/projetos");
    await expect(grid(page).first()).toBeVisible();
    const total = await grid(page).count();
    const filters = page.getByRole("group", { name: "Filtrar por tecnologia" });
    const chips = filters.getByRole("button");
    expect(await chips.count()).toBeLessThanOrEqual(10);
    await expect(chips.first()).toHaveText("Todos");
    await expect(chips.first()).toHaveAttribute("aria-pressed", "true");

    const airflow = filters.getByRole("button", { name: "Airflow", exact: true });
    await airflow.click();
    await expect(airflow).toHaveAttribute("aria-pressed", "true");
    await expect(filters.locator('[aria-pressed="true"]')).toHaveCount(1);
    const filtered = await grid(page).count();
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(total);
    for (const card of await grid(page).all()) {
      await expect(card.locator(".chip", { hasText: /^Airflow$/ })).toHaveCount(1);
    }

    await filters.getByRole("button", { name: "Todos" }).click();
    await expect(grid(page)).toHaveCount(total);
  });

  test("Projetos mostra o badge de visitante em cada card", async ({ page }) => {
    await page.goto("/projetos");
    await expect(grid(page).first()).toBeVisible();
    for (const card of await grid(page).all()) {
      await expect(card.locator(".badge")).toHaveCount(1);
      await expect(card.locator(".badge")).toHaveText(/^(Narração pronta|Publicado)$/);
    }
  });

  test("4. sidebar marca a página atual; projeto mantém 'Projetos' ativo", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    for (const r of ROUTES) {
      await page.goto(r.path);
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    }
    await page.goto("/habilidades");
    await expect(nav.getByRole("link", { name: "Habilidades" })).toHaveAttribute("aria-current", "page");

    await page.goto("/projetos");
    await grid(page).first().click();
    await expect(page).toHaveURL(/\/projetos\/[^/]+$/);
    await expect(nav.getByRole("link", { name: "Projetos" })).toHaveAttribute("aria-current", "page");
  });

  test("5. menu móvel em 375 px: abre, fecha com Escape, clique fora e ao navegar", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS["375x812"]);
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Abrir menu" });
    const sidebar = page.locator("#sidebar");
    await expect(sidebar).toBeHidden();

    await menu.click();
    await expect(sidebar).toBeVisible();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(sidebar).toBeHidden();
    await expect(menu).toBeFocused();

    await menu.click();
    await expect(sidebar).toBeVisible();
    await page.mouse.click(360, 400); // véu, fora do painel de 280 px
    await expect(sidebar).toBeHidden();

    await menu.click();
    await sidebar.getByRole("link", { name: "Sobre" }).click();
    await expect(page).toHaveURL(/\/sobre$/);
    await expect(sidebar).toBeHidden();
    await expect(page.locator("main")).toBeFocused();
  });

  test("6. URL direta de cada página com título de aba próprio", async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(r.path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(r.h1);
      await expect(page).toHaveTitle(r.title);
    }
  });

  test("7. 'Baixar Currículo' baixa o arquivo e mostra o toast", async ({ page }) => {
    await page.goto("/");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Baixar Currículo" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
    await expect(page.getByRole("status")).toContainText("Download do currículo iniciado");
  });

  test("8. rota inexistente → 'Não encontrado' com volta ao Início", async ({ page }) => {
    await page.goto("/nao-existe");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Não encontrado");
    await expect(page).toHaveTitle("Não encontrado — Anderson Martins");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await page.getByRole("link", { name: "Voltar ao Início" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("9. nenhum controle de estúdio sem sessão", async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(r.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("button", { name: STUDIO })).toHaveCount(0);
    }
  });

  test("conteúdo: experiência atual destacada, certificações e contato sem formulário", async ({ page }) => {
    await page.goto("/experiencia");
    await expect(page.locator(".tl li.is-cur")).toHaveCount(1);
    await page.goto("/certificacoes");
    await expect(page.locator("article.pcard")).not.toHaveCount(0);
    // Cada certificação tem credentialUrl (feature 003): um "Ver credencial" por card (FR-008).
    await expect(page.getByRole("link", { name: /Ver credencial/ })).toHaveCount(await page.locator("article.pcard").count());
    await page.goto("/contato");
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator(".linkrow")).toHaveCount(3);
  });

  test("sem rolagem horizontal em 320 px", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS["320x640"]);
    for (const r of [...ROUTES, { path: "/nao-existe" }]) {
      await page.goto(r.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `rolagem horizontal em ${r.path}`).toBeLessThanOrEqual(0);
    }
  });
});
