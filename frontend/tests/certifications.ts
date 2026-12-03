/** Apoio dos testes de certificações (feature 007), no modo mock. */
import { expect, type Page } from "@playwright/test";

export const KEY = "nocturne:mock-certifications:padrao";
export const DEA = "Databricks Certified Data Engineer Associate";
export const SQL = "Databricks SQL Analytics Knowledge Badge";

export const cards = (page: Page) => page.locator("article.pcard");
export const card = (page: Page, name: string) => cards(page).filter({ has: page.getByRole("heading", { name }) });
export const names = (page: Page) => page.locator("article.pcard h2");
export const addButton = (page: Page) => page.locator("#cert-add");
export const addDialog = (page: Page) => page.getByRole("dialog", { name: "Adicionar certificação" });
export const editDialog = (page: Page) => page.getByRole("dialog", { name: "Editar certificação" });

export async function openAsOwner(page: Page) {
  await page.goto("/certificacoes");
  await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
  const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await d.getByLabel("Usuário").fill("dev");
  await d.getByLabel("Senha").fill("dev-nocturne");
  await d.getByRole("button", { name: "Entrar" }).click();
  await expect(addButton(page)).toBeVisible();
}

/** Grava o cadastro do mock, como outra aba faria. */
export async function store(page: Page, items: object[]) {
  await page.evaluate(([k, v]) => window.localStorage.setItem(k as string, v as string), [KEY, JSON.stringify(items)]);
}
