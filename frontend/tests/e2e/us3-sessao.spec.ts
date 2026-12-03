/**
 * US3 — Proprietário entra e sai do estúdio (spec.md, cenários 1–8; tasks.md T068). Modo mock.
 * Credencial do mock: dev / dev-nocturne (sessão de 120 min).
 */
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "credencial e bloqueio simulados pelo mock");

const RASCUNHO = "/projetos/6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67"; // "Modelo Dimensional de Eventos"

const corner = (page: Page) => page.locator(".corner");
const enterButton = (page: Page) => corner(page).getByRole("button", { name: "Entrar" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Entrar no estúdio" });

async function login(page: Page, user = "dev", pass = "dev-nocturne") {
  await enterButton(page).click();
  await dialog(page).getByLabel("Usuário").fill(user);
  await dialog(page).getByLabel("Senha").fill(pass);
  await dialog(page).getByRole("button", { name: "Entrar" }).click();
}

async function expectOwner(page: Page) {
  await expect(corner(page).getByRole("button", { name: "Novo projeto" })).toBeVisible();
  await expect(corner(page).locator(".userpill")).toHaveText("Anderson");
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
  await expect(page.locator(".me")).toContainText("Anderson M.");
  await expect(page.locator(".me")).toContainText("admin");
}

test.describe("US3 — sessão do proprietário", () => {
  test("1. diálogo: foco em Usuário; fecha com Escape, botão e clique fora, devolvendo o foco", async ({ page }) => {
    await page.goto("/");
    await enterButton(page).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByLabel("Usuário")).toBeFocused();
    await expect(dialog(page)).toContainText("Sem cadastro público · contas criadas pelo administrador");

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(enterButton(page)).toBeFocused();

    await enterButton(page).click();
    await dialog(page).getByRole("button", { name: "Fechar" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(enterButton(page)).toBeFocused();

    await enterButton(page).click();
    await page.mouse.click(10, 10); // véu
    await expect(dialog(page)).toHaveCount(0);
    await expect(enterButton(page)).toBeFocused();
  });

  test("2. login válido: spinner, toast, 'Novo projeto', pílula e bloco da sidebar", async ({ page }) => {
    await page.goto("/");
    await login(page);
    await expect(dialog(page).getByRole("button", { name: "Entrar" })).toHaveAttribute("aria-busy", "true");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Bem-vindo de volta, Anderson");
    await expectOwner(page);
    await expect(enterButton(page)).toHaveCount(0);
  });

  test("3. credenciais erradas e campos vazios", async ({ page }) => {
    await page.goto("/");
    await enterButton(page).click();
    await dialog(page).getByRole("button", { name: "Entrar" }).click();
    await expect(dialog(page)).toContainText("Informe o usuário.");
    await expect(dialog(page)).toContainText("Informe a senha.");
    await expect(dialog(page).getByLabel("Usuário")).toBeFocused();

    await dialog(page).getByLabel("Usuário").fill("dev");
    await dialog(page).getByLabel("Senha").fill("errada");
    await dialog(page).getByRole("button", { name: "Entrar" }).click();
    const pass = dialog(page).getByLabel("Senha");
    await expect(pass).toHaveAttribute("aria-invalid", "true");
    await expect(dialog(page)).toContainText("Usuário ou senha inválidos.");
    await expect(pass).toHaveValue("");
    await expect(enterButton(page)).toBeVisible(); // segue visitante
  });

  test("4. bloqueio por tentativas: tempo de espera e botão desabilitado", async ({ page }) => {
    await page.goto("/");
    await enterButton(page).click();
    for (let i = 0; i < 5; i++) {
      await dialog(page).getByLabel("Usuário").fill("dev");
      await dialog(page).getByLabel("Senha").fill(`errada-${i}`);
      await dialog(page).getByRole("button", { name: "Entrar" }).click();
      await expect(dialog(page).getByRole("button", { name: "Entrar" })).not.toHaveAttribute("aria-busy", "true");
    }
    await expect(dialog(page)).toContainText("Tente de novo em 15 min.");
    await expect(dialog(page).getByRole("button", { name: "Entrar" })).toBeDisabled();
    // Fechar e abrir de novo mantém o bloqueio.
    await page.keyboard.press("Escape");
    await enterButton(page).click();
    await expect(dialog(page).getByRole("button", { name: "Entrar" })).toBeDisabled();
  });

  test("5. recarregar mantém a sessão, sem mostrar 'Entrar' durante a confirmação", async ({ page }) => {
    await page.goto("/");
    await login(page);
    await expectOwner(page);
    // Registra se "Entrar" aparecer em algum momento no canto depois do reload.
    await page.addInitScript(() => {
      const w = window as unknown as { __sawEnter?: boolean };
      w.__sawEnter = false;
      new MutationObserver(() => {
        const btn = document.querySelector(".corner button");
        if (btn && btn.textContent?.trim() === "Entrar") w.__sawEnter = true;
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await page.reload();
    await expectOwner(page);
    expect(await page.evaluate(() => (window as unknown as { __sawEnter?: boolean }).__sawEnter)).toBe(false);
    await page.getByRole("link", { name: "Sobre" }).click();
    await expectOwner(page);
  });

  test("6. 'Sair': toast 'Sessão encerrada' e rascunho aberto vira 'Não encontrado'", async ({ page }) => {
    await page.goto("/");
    await login(page);
    await expectOwner(page);
    await page.goto(RASCUNHO);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modelo Dimensional de Eventos");
    await expect(page.locator(".phead .badge").first()).toHaveText("Rascunho");

    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("status")).toContainText("Sessão encerrada");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Não encontrado");
    await expect(corner(page).getByRole("button", { name: "Novo projeto" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sair" })).toHaveCount(0);
    await expect(enterButton(page)).toBeVisible();
  });

  test("7. aviso a 5 min; ao expirar, a ação de estúdio abre o login e o estúdio continua na tela", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-11-29T12:00:00Z") });
    await page.goto("/");
    await login(page);
    await expectOwner(page);

    await page.clock.fastForward("01:55:01");
    await expect(page.getByRole("status")).toContainText("Sua sessão termina em 5 minutos.");
    await expect(page.getByRole("status").getByRole("button", { name: "Entrar de novo" })).toBeVisible();

    await page.clock.fastForward("05:00");
    await expect(page.getByRole("status")).toContainText("Sua sessão terminou. Entre de novo para continuar.");
    // Os controles continuam montados (o que estava em edição não se perde).
    await expect(corner(page).getByRole("button", { name: "Novo projeto" })).toBeVisible();

    await corner(page).getByRole("button", { name: "Novo projeto" }).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByLabel("Usuário").fill("dev");
    await dialog(page).getByLabel("Senha").fill("dev-nocturne");
    await dialog(page).getByRole("button", { name: "Entrar" }).click();
    await expect(dialog(page)).toHaveCount(0);
    // Depois de entrar, a ação pode ser repetida.
    await corner(page).getByRole("button", { name: "Novo projeto" }).click();
    await expect(page.getByRole("dialog", { name: "Novo projeto" })).toBeVisible();
  });

  test("8. outra aba exige login (sessão só da aba)", async ({ page, context }) => {
    await page.goto("/");
    await login(page);
    await expectOwner(page);
    const other = await context.newPage();
    await other.goto("/");
    await expect(enterButton(other)).toBeVisible();
    await expect(other.getByRole("button", { name: "Sair" })).toHaveCount(0);
  });

  test("sem sessão, nenhum controle de estúdio (SC-008)", async ({ page }) => {
    await page.goto("/projetos");
    await expect(enterButton(page)).toBeVisible();
    await expect(page.getByRole("button", { name: /Novo projeto|Sair/ })).toHaveCount(0);
  });
});
