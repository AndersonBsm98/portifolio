/**
 * US6 — Apresentação técnica por IA e áudio (spec.md, cenários 1–11; tasks.md T104). Modo mock.
 * Feature 006 (T034): a geração pelo Gemini grava um rascunho segmentado, mostra a etapa real e não
 * exige despublicar.
 * Os jobs do mock avançam pelo relógio: o teste instala o relógio do Playwright e avança o tempo
 * (geração ~8 s, áudio ~5 s, polling a cada 3 s). Falhas forçadas por `#falha:<código>` e `#limite`
 * no direcionamento técnico.
 */
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "usa os jobs simulados do mock");

const ID = {
  semNarracao: "9e05f5a1-e3bc-45b6-8adb-f2bd7ecf819a", // "Qualidade de Dados": vídeo pronto, sem apresentação
  vazio: "5ac1b16d-af7e-41d2-8c96-be7f3a8b4d56", // sem vídeo
  pronto: "6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67", // texto + áudio desatualizado
  midas: "2d9f5e3a-7c4b-4eaf-9f63-8b4c0d5e1a23", // publicado
};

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

const panel = (page: Page) => page.locator("#narration-panel");
const headerBadges = (page: Page) => page.locator(".phead .badge");
/**
 * Avança o relógio até o job terminar e o polling perceber. Cada consulta só é agendada quando a
 * anterior termina, então um único salto dispara uma consulta: avança, espera a resposta e avança
 * de novo para a consulta seguinte.
 */
async function advanceJob(page: Page, ms: number) {
  await page.clock.fastForward(ms);
  await page.waitForTimeout(400);
  await page.clock.fastForward(3_500);
  await page.waitForTimeout(400);
  await page.clock.fastForward(3_500);
}
const finishNarration = (page: Page) => advanceJob(page, 12_000);
const finishAudio = (page: Page) => advanceJob(page, 9_000);

async function setAiContext(page: Page, text: string, save = true) {
  await page.getByLabel("Direcionamento técnico para a IA").fill(text);
  if (save) {
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");
  }
}

test.describe("US6 — narração e áudio", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("1 e 2. pendente: prompt do sistema somente leitura; sem vídeo, botão indisponível", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await expect(panel(page).locator(".aitag")).toHaveText("Narração IA");
    await expect(panel(page)).toContainText("A IA assiste ao vídeo e escreve uma apresentação técnica do projeto.");
    await expect(panel(page).locator(".promptbox")).toContainText("Prompt do sistema");
    await expect(panel(page).locator(".promptbox")).toContainText("Versão v1 · Definido pela equipe");
    await expect(panel(page).locator(".promptbox textarea, .promptbox input")).toHaveCount(0);
    const btn = panel(page).getByRole("button", { name: "Narrar projeto com IA" });
    await expect(btn).toBeDisabled();
    await expect(panel(page)).toContainText("Envie o vídeo primeiro.");
    await expect(page.getByText("Isso orienta a IA a apresentar o projeto e não aparece para visitantes.")).toBeVisible();
  });

  test("3 e 4. gerar: etapas em sequência sem %, botão desabilitado, rascunho segmentado com aviso", async ({ page }) => {
    await page.goto(`/projetos/${ID.semNarracao}`);
    await expect(panel(page).getByTestId("privacy-notice")).toHaveText(
      "No plano gratuito do Gemini, o vídeo e o texto enviados podem ser usados pelo Google para melhorar os produtos dele.",
    );
    await page.getByLabel("Direcionamento técnico para a IA").fill("Destacar os alertas automáticos.");
    await panel(page).getByRole("button", { name: "Narrar projeto com IA" }).click();

    const stage = panel(page).getByTestId("narration-stage");
    await expect(panel(page).locator(".wave")).toBeVisible();
    await expect(stage).toHaveAttribute("aria-live", "polite");
    await expect(stage).toHaveText("Validando vídeo…");
    await expect(panel(page).getByTestId("elapsed")).toHaveText(/^\d\d:\d\d$/);
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Gerando"]);
    await expect(page.locator("#video-panel").getByRole("button", { name: "Narrar projeto com IA" })).toBeDisabled();

    // As etapas avançam a cada consulta (polling de 3 s; ~1,3 s por etapa no mock).
    const seen = new Set<string>([(await stage.textContent()) ?? ""]);
    for (let i = 0; i < 2; i++) {
      await page.clock.fastForward(3_500);
      await page.waitForTimeout(400);
      if (await stage.isVisible()) seen.add((await stage.textContent()) ?? "");
    }
    expect(seen.size).toBeGreaterThan(1);
    await expect(panel(page)).not.toContainText("%");

    // O direcionamento foi salvo antes de gerar.
    await expect(page.getByRole("button", { name: "Salvar alterações" })).toHaveClass(/btn--outline/);

    await finishNarration(page);
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Narração pronta"]);
    await expect(panel(page).getByTestId("segment")).toHaveCount(5);
    await expect(panel(page).locator(".badge", { hasText: "Em revisão" })).toBeVisible();
    await expect(panel(page)).toContainText("00:00.0–00:02.0");
    await expect(panel(page)).toContainText(/Trecho 1: .*palavras\/s, rápido demais para a fala/);
    await expect(panel(page)).toContainText("Destacar os alertas automáticos.");
    await expect(panel(page).getByRole("button", { name: "Gerar de novo" })).toBeVisible();

    await page.reload();
    await expect(panel(page).getByTestId("segment")).toHaveCount(5);
    await expect(page.getByLabel("Direcionamento técnico para a IA")).toHaveValue("Destacar os alertas automáticos.");
  });

  test("5. gerar de novo com rascunho pede confirmação; sem confirmar nada muda", async ({ page }) => {
    await page.goto(`/projetos/${ID.semNarracao}`);
    await panel(page).getByRole("button", { name: "Narrar projeto com IA" }).click();
    await finishNarration(page);
    await panel(page).getByRole("button", { name: "Gerar de novo" }).click();
    const d = page.getByRole("dialog", { name: "Substituir a narração em revisão?" });
    await expect(d).toContainText("A narração aprovada não muda.");
    await d.getByRole("button", { name: "Cancelar" }).click();
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Narração pronta"]);
    await panel(page).getByRole("button", { name: "Gerar de novo" }).click();
    await d.getByRole("button", { name: "Gerar de novo" }).click();
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Gerando"]);
  });

  test("5b. narração antiga em Markdown: gerar não pede confirmação e não apaga o texto antigo", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await panel(page).getByRole("button", { name: "Regerar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Gerando"]);
    await finishNarration(page);
    await expect(panel(page).getByTestId("segment")).toHaveCount(5);
  });

  test("6. cada motivo de falha com a mensagem do contrato e 'Tentar de novo'", async ({ page }) => {
    const cases: Array<[string, string]> = [
      ["QUOTA_EXHAUSTED", "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico)."],
      ["RATE_LIMITED", "Limite de requisições por minuto do Gemini atingido. Aguarde um minuto e tente de novo."],
      ["TIMESTAMPS_INCONSISTENT", "A narração gerada tinha horários ou formato inválidos. Tente de novo."],
      ["INTERRUPTED", "A geração foi interrompida porque o servidor reiniciou."],
    ];
    await page.goto(`/projetos/${ID.semNarracao}`);
    for (const [code, text] of cases) {
      await setAiContext(page, `#falha:${code}`);
      const button = panel(page).getByRole("button", { name: /Narrar projeto com IA|Tentar de novo/ });
      await button.click();
      await expect(headerBadges(page)).toHaveText(["Rascunho", "Gerando"]);
      await finishNarration(page);
      await expect(headerBadges(page)).toHaveText(["Rascunho", "Falha na narração"]);
      await expect(panel(page).getByRole("alert")).toHaveText(text);
      await expect(panel(page).getByRole("button", { name: "Tentar de novo" })).toBeVisible();
      await expect(panel(page).locator(".aitag")).toBeVisible();
    }
  });

  test("6b. falha mantém o conteúdo anterior visível", async ({ page }) => {
    await page.goto(`/projetos/${ID.semNarracao}`);
    await panel(page).getByRole("button", { name: "Narrar projeto com IA" }).click();
    await finishNarration(page);
    await setAiContext(page, "#falha:QUOTA_EXHAUSTED");
    await panel(page).getByRole("button", { name: "Gerar de novo" }).click();
    await page.getByRole("dialog", { name: "Substituir a narração em revisão?" }).getByRole("button", { name: "Gerar de novo" }).click();
    await finishNarration(page);
    await expect(panel(page).getByRole("alert")).toHaveText(
      "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico).",
    );
    await expect(panel(page).getByTestId("segment")).toHaveCount(5);
  });

  test("7. editar: contador 12.000, prévia, avisos; cancelar confirma; salvar grava", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await panel(page).getByRole("button", { name: "Editar" }).click();
    const editor = panel(page).getByLabel("Apresentação técnica (Markdown)");
    await expect(editor).toBeVisible();
    await expect(panel(page).locator(".field__count")).toContainText("/12.000");
    await expect(panel(page)).toContainText("A seção “Pontos a confirmar” não aparece para visitantes.");
    await expect(panel(page)).not.toContainText("Salvar deixa o áudio desatualizado"); // áudio já desatualizado

    await editor.fill("## Visão geral\nTexto revisado pelo proprietário.");
    await panel(page).getByRole("tab", { name: "Pré-visualizar" }).click();
    await expect(panel(page).locator(".mdedit__preview")).toContainText("Texto revisado pelo proprietário.");

    await panel(page).getByRole("button", { name: "Cancelar" }).click();
    const discard = page.getByRole("dialog", { name: "Descartar alterações?" });
    await discard.getByRole("button", { name: "Continuar editando" }).click();
    await panel(page).getByRole("button", { name: "Salvar apresentação" }).click();
    await expect(page.getByRole("status")).toContainText("Apresentação salva");
    await expect(panel(page)).toContainText("Texto revisado pelo proprietário.");
    await expect(panel(page).locator(".aitag")).toHaveText("Narração IA");
  });

  test("8. publicado: gera sem pedir para despublicar", async ({ page }) => {
    await page.goto(`/projetos/${ID.midas}`);
    await panel(page).getByRole("button", { name: "Regerar" }).click();
    await expect(page.getByRole("dialog", { name: "Despublicar projeto?" })).toHaveCount(0);
    await expect(panel(page)).not.toContainText("Despublique o projeto");
    await expect(headerBadges(page)).toContainText(["Gerando"]);
  });

  test("9. áudio: gerar, ouvir; editar depois deixa desatualizado; falha", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await expect(panel(page)).toContainText("O áudio está desatualizado e não aparece para visitantes.");
    await panel(page).getByRole("button", { name: "Gerar áudio novamente" }).click();
    await expect(panel(page)).toContainText("Gerando o áudio…");
    await finishAudio(page);
    await panel(page).getByRole("button", { name: "Ouvir voz" }).click();
    await expect(panel(page).getByRole("group", { name: /Áudio da apresentação/ })).toBeVisible();

    await panel(page).getByRole("button", { name: "Editar" }).click();
    await expect(panel(page)).toContainText(
      "Salvar deixa o áudio desatualizado; ele não aparecerá para visitantes até ser gerado de novo.",
    );
    await panel(page).getByLabel("Apresentação técnica (Markdown)").fill("## Visão geral\nNovo texto.");
    await panel(page).getByRole("button", { name: "Salvar apresentação" }).click();
    await expect(panel(page)).toContainText("O áudio está desatualizado e não aparece para visitantes.");

    await setAiContext(page, "#falha:TTS_FAILED");
    await panel(page).getByRole("button", { name: "Gerar áudio novamente" }).click();
    await finishAudio(page);
    await expect(panel(page)).toContainText("Não foi possível gerar o áudio.");
    await expect(panel(page).getByRole("button", { name: "Tentar de novo" })).toBeVisible();
  });

  test("10. limite diário e voz indisponível: mensagem, sem alterar o que existe", async ({ page }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await setAiContext(page, "#limite #falha:TTS_UNAVAILABLE");
    await panel(page).getByRole("button", { name: "Regerar" }).click();
    await expect(page.getByRole("status")).toContainText("Limite diário de gerações atingido. Tente de novo amanhã.");
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Narração pronta"]);

    await panel(page).getByRole("button", { name: "Gerar áudio novamente" }).click();
    await expect(page.getByRole("status")).toContainText("A geração de voz está indisponível agora.");
    await expect(panel(page)).toContainText("O áudio está desatualizado e não aparece para visitantes.");
  });

  test("US3. editar horário além do fim → erro no campo, nada salvo; descartar pede confirmação", async ({ page }) => {
    await page.goto(`/projetos/${ID.semNarracao}`);
    await panel(page).getByRole("button", { name: "Narrar projeto com IA" }).click();
    await finishNarration(page);
    await panel(page).getByRole("button", { name: "Editar" }).click();
    await expect(panel(page).getByTestId("segment-editor-row")).toHaveCount(5);
    await expect(panel(page).getByRole("button", { name: /adicionar|excluir|remover/i })).toHaveCount(0);

    const end = panel(page).locator("#seg-4-end");
    await end.fill("00:59.0");
    await end.blur();
    await expect(panel(page).locator("#seg-4-end-err")).toHaveText("Depois do fim do vídeo (00:42.0).");
    await expect(end).toHaveAttribute("aria-invalid", "true");
    await panel(page).getByRole("button", { name: "Salvar" }).click();
    await expect(panel(page).getByTestId("segment-editor-row")).toHaveCount(5); // continua editando

    await panel(page).getByRole("button", { name: "Descartar" }).click();
    const d = page.getByRole("dialog", { name: "Descartar alterações?" });
    await expect(d).toContainText("As alterações nos trechos serão perdidas.");
    await d.getByRole("button", { name: "Descartar" }).click();
    await expect(panel(page)).toContainText("00:33.0–00:41.5");
  });

  test("US3. editar texto → 'Em revisão'; aprovar → 'Aprovada em…' e o visitante vê; falha depois mantém a aprovada", async ({ page, context }) => {
    await page.goto(`/projetos/${ID.midas}`);
    await panel(page).getByRole("button", { name: "Regerar" }).click();
    await finishNarration(page);

    await panel(page).getByRole("button", { name: "Editar" }).click();
    await panel(page).locator("#seg-1-text").fill("Texto revisado pelo proprietário para o trecho dois.");
    await panel(page).getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("status")).toContainText("Edição salva na narração em revisão");
    await expect(panel(page).locator(".badge", { hasText: "Em revisão" })).toBeVisible();
    await expect(panel(page)).toContainText("Texto revisado pelo proprietário para o trecho dois.");

    await panel(page).getByRole("button", { name: "Aprovar e publicar narração" }).click();
    await expect(page.getByRole("status")).toContainText("Narração aprovada e publicada");
    await expect(panel(page).locator(".badge", { hasText: /^Aprovada em \d\d\/\d\d/ })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Aprovar e publicar narração" })).toBeDisabled();

    const visitor = await context.newPage();
    await visitor.goto(`/projetos/${ID.midas}`);
    await expect(visitor.getByText("Texto revisado pelo proprietário para o trecho dois.").first()).toBeVisible();

    await setAiContext(page, "#falha:QUOTA_EXHAUSTED");
    await panel(page).getByRole("button", { name: "Gerar de novo" }).click();
    await page.getByRole("dialog", { name: "Substituir a narração em revisão?" }).getByRole("button", { name: "Gerar de novo" }).click();
    await finishNarration(page);
    await expect(panel(page).getByRole("alert")).toContainText("Cota gratuita do Gemini esgotada.");
    await visitor.reload();
    await expect(visitor.getByText("Texto revisado pelo proprietário para o trecho dois.").first()).toBeVisible();
  });

  test("T112. 'Narrar projeto com IA' do painel de vídeo inicia a geração", async ({ page }) => {
    await page.goto(`/projetos/${ID.semNarracao}`);
    await page.locator("#video-panel").getByRole("button", { name: "Narrar projeto com IA" }).click();
    await expect(headerBadges(page)).toHaveText(["Rascunho", "Gerando"]);
    await expect(panel(page).locator(".wave")).toBeVisible();
  });
});
