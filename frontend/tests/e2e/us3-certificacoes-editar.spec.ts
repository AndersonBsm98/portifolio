/** Feature 007, US3 — proprietário edita certificação. */
import { expect, test } from "@playwright/test";
import { card, DEA, editDialog, names, openAsOwner, SQL, store } from "../certifications";

test.skip(process.env.E2E_API === "real", "usa o seed e a credencial do mock");
test.beforeEach(async ({ page }) => openAsOwner(page));

test("abre preenchido, salva, reordena, persiste e esvazia opcional", async ({ page }) => {
  await page.getByRole("button", { name: `Editar ${SQL}` }).click();
  const d = editDialog(page);
  await expect(d.getByLabel("Nome")).toHaveValue(SQL);
  await expect(d.getByLabel("Mês de emissão")).toHaveValue("05");
  await expect(d.getByLabel("Ano")).toHaveValue("2026");
  await expect(d.getByLabel("Emissor")).toHaveValue("Databricks");
  await d.getByLabel("Mês de emissão").selectOption("08");
  await d.getByLabel("Link da credencial").fill("https://exemplo.org/nova");
  await d.getByLabel("Tipo").fill("");
  await d.getByRole("button", { name: "Salvar" }).click();
  await expect(d).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await expect(names(page)).toHaveText([SQL, DEA]);
    await expect(card(page, SQL)).toContainText("ago. 2026");
    await expect(card(page, SQL)).not.toContainText("·");
    await expect(card(page, SQL).getByRole("link")).toHaveAttribute("href", "https://exemplo.org/nova");
    await page.reload();
  }
});

test("cancelar não muda; inválido mostra o erro", async ({ page }) => {
  await page.getByRole("button", { name: `Editar ${DEA}` }).click();
  const d = editDialog(page);
  await d.getByLabel("Nome").fill(" ");
  await d.getByRole("button", { name: "Salvar" }).click();
  await expect(d).toContainText("Informe o nome da certificação.");
  await d.getByRole("button", { name: "Cancelar" }).click();
  await expect(names(page)).toHaveText([DEA, SQL]);
});

test("excluída em outra aba: avisa, relê e não recria", async ({ page }) => {
  await page.getByRole("button", { name: `Editar ${DEA}` }).click();
  await store(page, []);
  await editDialog(page).getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Certificação não encontrada.")).toBeVisible();
  await expect(editDialog(page)).toHaveCount(0);
  await expect(page.getByText("Nenhuma certificação cadastrada.")).toBeVisible();
});
