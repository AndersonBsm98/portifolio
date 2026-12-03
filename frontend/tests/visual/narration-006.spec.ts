/**
 * Portão visual da feature 006 (T071): capturas do painel "Narração IA" (processando, em revisão,
 * edição, aprovada, falha) e da página pública com o VoiceToggle, em 1440, 1024 e 375 px.
 * Saída: specs/006-gemini-narration-integration/validation/visual/. Modo mock.
 */
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { VIEWPORTS } from "../viewports";

test.skip(process.env.E2E_API === "real", "usa o mock");

const OUT = path.resolve(process.cwd(), "../specs/006-gemini-narration-integration/validation/visual");
const LAKEHOUSE = "/projetos/0b7d3c1e-5a2f-4c8e-9d41-6f2a8b3c9e01"; // publicado
const WIDTHS = ["1440x900", "1024x768", "375x812"] as const;

async function login(page: Page) {
  await page.clock.install({ time: new Date("2026-11-29T12:00:00Z") });
  await page.goto("/");
  await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
  const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await d.getByLabel("Usuário").fill("dev");
  await d.getByLabel("Senha").fill("dev-nocturne");
  await d.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Novo projeto" })).toBeVisible();
}

async function finish(page: Page) {
  for (const ms of [12_000, 3_500, 3_500]) {
    await page.clock.fastForward(ms);
    await page.waitForTimeout(400);
  }
}

const panel = (page: Page) => page.locator("#narration-panel");
const shot = (page: Page, name: string, vp: string) =>
  panel(page).screenshot({ path: path.join(OUT, `${name}-${vp}.png`), animations: "disabled" });

for (const vp of WIDTHS) {
  test(`painel e página pública — ${vp}`, async ({ page, context }) => {
    await login(page);
    await page.setViewportSize(VIEWPORTS[vp]);
    await page.goto(LAKEHOUSE);

    // falha
    await page.getByLabel("Direcionamento técnico para a IA").fill("#falha:QUOTA_EXHAUSTED");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");
    await panel(page).getByRole("button", { name: /Regerar|Narrar projeto com IA/ }).click();
    await finish(page);
    await expect(panel(page).getByRole("button", { name: /Tentar de novo|Regerar|Gerar de novo|Narrar projeto com IA/ }).first()).toBeVisible();
    await shot(page, "falha", vp);

    // processando
    await page.getByLabel("Direcionamento técnico para a IA").fill("Foque no fluxo de validação.");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");
    await panel(page).getByRole("button", { name: /Tentar de novo|Regerar|Gerar de novo|Narrar projeto com IA/ }).first().click();
    await page.clock.fastForward(3_000);
    await expect(panel(page).getByTestId("narration-stage")).toBeVisible();
    await shot(page, "processando", vp);

    // em revisão
    await finish(page);
    await expect(panel(page).getByRole("button", { name: "Aprovar e publicar narração" })).toBeVisible();
    await shot(page, "em-revisao", vp);

    // edição
    await panel(page).getByRole("button", { name: "Editar" }).click();
    await expect(panel(page).locator("#seg-0-text")).toBeVisible();
    await shot(page, "edicao", vp);
    await panel(page).getByRole("button", { name: "Descartar" }).click();
    const confirm = page.getByRole("dialog");
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button").last().click();

    // aprovada
    await panel(page).getByRole("button", { name: "Aprovar e publicar narração" }).click();
    await expect(page.getByRole("status")).toContainText("Narração aprovada e publicada");
    await shot(page, "aprovada", vp);

    // página pública com a narração aprovada e o VoiceToggle ligado
    const visitor = await context.newPage();
    await visitor.setViewportSize(VIEWPORTS[vp]);
    await visitor.addInitScript(() => {
      const synth = {
        speaking: false,
        getVoices: () => [{ lang: "pt-BR", name: "Voz falsa" }],
        speak: () => undefined,
        cancel: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };
      Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    });
    await visitor.goto(LAKEHOUSE);
    const toggle = visitor.getByRole("button", { name: "Ouvir narração" });
    await expect(toggle).toBeVisible();
    await visitor.screenshot({ path: path.join(OUT, `publica-voz-desligada-${vp}.png`), fullPage: true });
    await toggle.click();
    await visitor.getByRole("button", { name: "Ver trechos com horário" }).click();
    await visitor.screenshot({ path: path.join(OUT, `publica-voz-ligada-trechos-${vp}.png`), fullPage: true });
  });
}
