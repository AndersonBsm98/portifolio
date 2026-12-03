/** Feature 007, US4 — proprietário exclui certificação. */
import { expect, test } from "@playwright/test";
import { addButton, DEA, names, openAsOwner, SQL, store } from "../certifications";

test.skip(process.env.E2E_API === "real", "usa o seed e a credencial do mock");
test.beforeEach(async ({ page }) => openAsOwner(page));

test("cancelar e Escape não mudam; confirmar remove, persiste e devolve o foco", async ({ page }) => {
  const confirm = page.getByRole("dialog", { name: "Excluir certificação?" });
  const del = page.getByRole("button", { name: `Excluir ${DEA}` });
  await del.click();
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await expect(del).toBeFocused();
  await del.click();
  await page.keyboard.press("Escape");
  await expect(names(page)).toHaveText([DEA, SQL]);
  await del.click();
  await confirm.getByRole("button", { name: "Excluir" }).click();
  await expect(names(page)).toHaveText([SQL]);
  await expect(addButton(page)).toBeFocused();
  await page.reload();
  await expect(names(page)).toHaveText([SQL]);
  await page.getByRole("button", { name: `Excluir ${SQL}` }).click();
  await confirm.getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Nenhuma certificação cadastrada.")).toBeVisible();
});

test("já excluída em outra aba: avisa e relê", async ({ page }) => {
  await page.getByRole("button", { name: `Excluir ${DEA}` }).click();
  await store(page, []);
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Certificação não encontrada.")).toBeVisible();
  await expect(page.getByText("Nenhuma certificação cadastrada.")).toBeVisible();
});
