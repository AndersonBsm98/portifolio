/** Feature 007, US2 — proprietário adiciona certificação. */
import { expect, test } from "@playwright/test";
import { addButton, addDialog, cards, DEA, names, openAsOwner, SQL } from "../certifications";

test.skip(process.env.E2E_API === "real", "usa o seed e a credencial do mock");

test("adiciona na posição da data e persiste, inclusive para o visitante", async ({ page, context }) => {
  await openAsOwner(page);
  await addButton(page).click();
  const d = addDialog(page);
  await expect(d.getByLabel("Nome")).toBeFocused();
  await d.getByLabel("Nome").fill("AZ-900");
  await d.getByLabel("Mês de emissão").selectOption("06");
  await d.getByLabel("Ano").fill("2026");
  await d.getByLabel("Link da credencial").fill("https://learn.microsoft.com/x");
  // Dois envios no mesmo instante: cria uma só.
  await d.locator("form").evaluate((f: HTMLFormElement) => {
    f.requestSubmit();
    f.requestSubmit();
  });
  await expect(d).toHaveCount(0);
  await expect(page.getByText("Certificação adicionada")).toBeVisible();
  await expect(names(page)).toHaveText([DEA, "AZ-900", SQL]);
  await page.reload();
  await expect(names(page)).toHaveText([DEA, "AZ-900", SQL]);

  const visitor = await context.newPage();
  await visitor.goto("/certificacoes");
  await expect(names(visitor)).toHaveText([DEA, "AZ-900", SQL]);
  await expect(addButton(visitor)).toHaveCount(0);
});

test("erros por campo, foco no primeiro e cancelar não grava", async ({ page }) => {
  await openAsOwner(page);
  await addButton(page).click();
  const d = addDialog(page);
  const save = d.getByRole("button", { name: "Adicionar" });
  await save.click();
  await expect(d).toContainText("Informe o nome da certificação.");
  await expect(d).toContainText("Informe o mês e um ano entre 1950 e 2100.");
  await expect(d.getByLabel("Nome")).toBeFocused();
  await d.getByLabel("Nome").fill("X");
  await save.click();
  await expect(d.getByLabel("Mês de emissão")).toBeFocused();
  await d.getByLabel("Mês de emissão").selectOption("01");
  await d.getByLabel("Ano").fill("2026");
  await d.getByLabel("Link da credencial").fill("http://inseguro.com");
  await save.click();
  await expect(d).toContainText("Use um link que comece com https://.");
  await expect(d.getByLabel("Link da credencial")).toBeFocused();
  await d.getByRole("button", { name: "Cancelar" }).click();
  await expect(addButton(page)).toBeFocused();
  await page.reload();
  await expect(cards(page)).toHaveCount(2);
});

test("sessão expirada: abre o login e mantém o preenchimento", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-02T12:00:00Z") });
  await openAsOwner(page);
  await addButton(page).click();
  const d = addDialog(page);
  await d.getByLabel("Nome").fill("AZ-900");
  await d.getByLabel("Mês de emissão").selectOption("06");
  await d.getByLabel("Ano").fill("2026");
  await page.clock.fastForward("02:00:10");
  await d.getByRole("button", { name: "Adicionar" }).click();
  await page.clock.runFor(2000);
  const login = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await expect(login).toBeVisible();
  await login.getByLabel("Usuário").fill("dev");
  await login.getByLabel("Senha").fill("dev-nocturne");
  await login.getByRole("button", { name: "Entrar" }).click();
  await page.clock.runFor(2000);
  await expect(login).toHaveCount(0);
  await expect(d.getByLabel("Nome")).toHaveValue("AZ-900");
  await d.getByRole("button", { name: "Adicionar" }).click();
  await page.clock.runFor(2000);
  await expect(names(page)).toHaveText([DEA, "AZ-900", SQL]);
});
