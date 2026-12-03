/**
 * US5 — Proprietário envia e troca o vídeo do projeto (spec.md, cenários 1–8; tasks.md T095).
 * Modo mock: o envio simulado leva ~7 s; o nome do arquivo escolhe a recusa do backend
 * (`codec`, `invalid`, `longo`). O conteúdo é o MP4 H.264 de public/mock-media.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "usa o envio simulado do mock");

const SAMPLE = readFileSync(fileURLToPath(new URL("../../public/mock-media/sample.mp4", import.meta.url)));
const ID = {
  vazio: "5ac1b16d-af7e-41d2-8c96-be7f3a8b4d56",
  pronto: "6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67",
  midas: "2d9f5e3a-7c4b-4eaf-9f63-8b4c0d5e1a23",
};
const DONE = { timeout: 15_000 };

async function login(page: Page) {
  await page.goto("/");
  await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
  const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await d.getByLabel("Usuário").fill("dev");
  await d.getByLabel("Senha").fill("dev-nocturne");
  await d.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Novo projeto" })).toBeVisible();
}

const mp4 = (name: string) => ({ name, mimeType: "video/mp4", buffer: SAMPLE });
const chooseFile = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) =>
  page.getByTestId("video-file").setInputFiles(file);
const panel = (page: Page) => page.locator("#video-panel");
const headerBadges = (page: Page) => page.locator(".phead .badge");

test.describe("US5 — envio de vídeo", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("1, 2 e 5. vazio → enviando (progresso, 'Processando') → validando → pronto", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await expect(panel(page)).toContainText("Envie o vídeo do projeto");
    await expect(panel(page)).toContainText("Arraste um arquivo MP4 (H.264) até 500 MB e 10 minutos.");
    await expect(panel(page).getByRole("button", { name: "Escolher arquivo" })).toBeVisible();

    await chooseFile(page, mp4("demo-final.mp4"));
    const bar = panel(page).getByRole("progressbar", { name: "Progresso do envio do vídeo" });
    await expect(bar).toBeVisible();
    await expect(panel(page).locator(".badge")).toHaveText("Enviando");
    await expect(panel(page)).toContainText("demo-final.mp4");
    await expect(panel(page).locator(".upload__info .mono")).toContainText("%");
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Processando"]);
    await expect.poll(async () => Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThan(20);

    await expect(panel(page)).toContainText("Validando vídeo…", DONE);
    await expect(page.getByRole("status")).toContainText("Vídeo enviado", DONE);
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Vídeo pronto"]);
    await expect(panel(page).getByRole("button", { name: "Reproduzir vídeo de Ingestão em Streaming" })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Trocar vídeo" })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Narrar projeto com IA" })).toBeVisible();
    await expect(panel(page).locator(".upload__info")).toContainText("demo-final.mp4");
    await expect(panel(page).locator(".upload__info .mono")).toContainText("00:42");
  });

  test("2b. arrastar e soltar usa o primeiro arquivo", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    const zone = page.locator(".upload--empty");
    const dt = await page.evaluateHandle((bytes) => {
      const t = new DataTransfer();
      t.items.add(new File([new Uint8Array(bytes)], "solto.mp4", { type: "video/mp4" }));
      t.items.add(new File([new Uint8Array(bytes)], "segundo.mp4", { type: "video/mp4" }));
      return t;
    }, [...SAMPLE]);
    await zone.dispatchEvent("dragenter", { dataTransfer: dt });
    await expect(zone).toHaveClass(/is-drag/);
    await zone.dispatchEvent("drop", { dataTransfer: dt });
    await expect(panel(page)).toContainText("solto.mp4");
    await expect(panel(page)).not.toContainText("segundo.mp4");
    await expect(page.getByRole("status")).toContainText("Vídeo enviado", DONE);
  });

  test("3. recusa local: não-MP4 é recusado antes de enviar e o estado anterior fica", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await chooseFile(page, { name: "clipe.mov", mimeType: "video/quicktime", buffer: SAMPLE });
    await expect(panel(page).getByRole("alert")).toHaveText("Envie um arquivo MP4.");
    await expect(panel(page).getByRole("progressbar")).toHaveCount(0);
    await expect(headerBadges(page)).toHaveText(["Rascunho"]);
    await expect(panel(page).getByRole("button", { name: "Escolher outro arquivo" })).toBeVisible();
  });

  test("4a. recusa do backend sem vídeo anterior: motivo claro e 'Falha no upload'", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await chooseFile(page, mp4("codec-hevc.mp4"));
    await expect(panel(page).getByRole("alert")).toHaveText(
      "O vídeo precisa estar em H.264. Exporte de novo nesse formato.",
      DONE,
    );
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Falha no upload"]);
    await expect(panel(page).getByRole("button", { name: "Escolher outro arquivo" })).toBeVisible();
  });

  test("4b. recusa do backend com vídeo anterior: o vídeo anterior continua", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await page.getByRole("button", { name: "Trocar vídeo" }).click();
    await page.getByRole("dialog", { name: "Trocar vídeo?" }).getByRole("button", { name: "Escolher novo vídeo" }).click();
    await chooseFile(page, mp4("invalid-corrompido.mp4"));
    await expect(panel(page).getByRole("alert")).toContainText("Não foi possível ler o vídeo.", DONE);
    await expect(panel(page).getByRole("alert")).toContainText("O vídeo anterior continua valendo.");
    await expect(panel(page)).toContainText("eventos.mp4");
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Narração pronta"]);
  });

  test("6. cancelar com confirmação volta ao estado anterior; sair avisa que o envio será perdido", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await chooseFile(page, mp4("cancelar.mp4"));
    await expect(panel(page).getByRole("progressbar")).toBeVisible();

    await page.getByRole("link", { name: "Sobre" }).click();
    const leave = page.getByRole("dialog", { name: "Sair durante o envio?" });
    await expect(leave).toContainText("O envio será perdido.");
    await leave.getByRole("button", { name: "Ficar" }).click();
    await expect(panel(page).getByRole("progressbar")).toBeVisible();

    await panel(page).getByRole("button", { name: "Cancelar envio" }).click();
    const d = page.getByRole("dialog", { name: "Cancelar envio?" });
    await d.getByRole("button", { name: "Continuar enviando" }).click();
    await expect(panel(page).getByRole("progressbar")).toBeVisible();
    await panel(page).getByRole("button", { name: "Cancelar envio" }).click();
    await d.getByRole("button", { name: "Cancelar envio" }).click();
    await expect(page.getByRole("status")).toContainText("Envio cancelado");
    await expect(panel(page)).toContainText("Envie o vídeo do projeto");
    await expect(headerBadges(page)).toHaveText(["Rascunho"]);
  });

  test("7 e 8. trocar vídeo avisa que a apresentação é mantida; publicado vale na hora", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await page.getByRole("button", { name: "Trocar vídeo" }).click();
    let d = page.getByRole("dialog", { name: "Trocar vídeo?" });
    await expect(d).toContainText("A apresentação atual será mantida e você poderá regerá-la depois.");
    await expect(d).not.toContainText("visitantes");
    await d.getByRole("button", { name: "Cancelar" }).click();

    await page.goto(`/projetos/${ID.midas}`);
    await page.getByRole("button", { name: "Trocar vídeo" }).click();
    d = page.getByRole("dialog", { name: "Trocar vídeo?" });
    await expect(d).toContainText("O novo vídeo passa a valer para visitantes assim que o envio terminar.");
  });

  test("outra aba vê 'Envio em andamento em outra sessão' e se atualiza ao terminar", async ({ page, context }) => {
    // A outra aba entra antes, para abrir o projeto enquanto o envio (~7 s) ainda corre.
    const other = await context.newPage();
    await login(other);

    await page.goto(`/projetos/${ID.vazio}`);
    await chooseFile(page, mp4("outra-aba.mp4"));
    await expect(panel(page).getByRole("progressbar")).toBeVisible();
    await other.goto(`/projetos/${ID.vazio}`);
    await expect(other.locator("#video-panel")).toContainText("Envio em andamento em outra sessão");
    await expect(other.locator(".phead .badge")).toHaveText(["Rascunho", "Processando"]);
    await expect(other.locator("#video-panel").getByRole("button", { name: "Trocar vídeo" })).toBeVisible({ timeout: 20_000 });
  });
});
