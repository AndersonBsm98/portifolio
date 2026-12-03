/** Feature 007 — axe e teclado em /certificacoes. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addButton, addDialog, cards, DEA, openAsOwner } from "../certifications";

test.skip(process.env.E2E_API === "real", "roda no modo mock");

async function audit(page: Page) {
  await page.waitForTimeout(700); // fim da entrada (reveal), que altera o contraste medido
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
}

test("visitante e erro", async ({ page }) => {
  await page.goto("/certificacoes");
  await expect(cards(page)).toHaveCount(2);
  await audit(page);
  await page.goto("/certificacoes?mock=erro");
  await expect(page.getByRole("alert")).toBeVisible();
  await audit(page);
});

test("proprietário, formulário com erros, exclusão e teclado", async ({ page }) => {
  await openAsOwner(page);
  await audit(page);
  await addButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(addDialog(page).getByLabel("Nome")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(addDialog(page)).toContainText("Informe o nome");
  await audit(page);
  await page.keyboard.press("Escape");
  await expect(addButton(page)).toBeFocused();
  await page.getByRole("button", { name: `Excluir ${DEA}` }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await audit(page);
});
