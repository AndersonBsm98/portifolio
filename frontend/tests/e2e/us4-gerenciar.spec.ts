/**
 * US4 — Proprietário cria, edita, publica, despublica e exclui projetos
 * (spec.md, cenários 1–10; tasks.md T077). Modo mock; cada teste tem o próprio banco do mock
 * (localStorage do contexto), compartilhado entre abas do mesmo contexto.
 */
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "usa o seed e a credencial do mock");

const ID = {
  vazio: "5ac1b16d-af7e-41d2-8c96-be7f3a8b4d56", // "Ingestão em Streaming": sem vídeo, sem descrição
  pronto: "6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67", // "Modelo Dimensional de Eventos": completo, com "Pontos a confirmar"
  falha: "7ce3d38f-c19a-43f4-8eb8-d09b5cad6f78", // "Painel de Logística"
  gerando: "8df4e490-d2ab-44a5-9fc9-e1ac6dbe7089", // "Detecção de Anomalias": narração em processamento
};

async function login(page: Page) {
  await page.goto("/");
  await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
  const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await d.getByLabel("Usuário").fill("dev");
  await d.getByLabel("Senha").fill("dev-nocturne");
  await d.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Novo projeto" })).toBeVisible();
}

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const header = (page: Page) => page.locator(".phead");
const cards = (page: Page) => page.locator(".grid3 a.pcard");

test.describe("US4 — gerenciar projetos", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("1. 'Novo projeto': título obrigatório, cancelar não cria, criar leva ao rascunho", async ({ page }) => {
    await page.getByRole("link", { name: "Projetos" }).first().click();
    // Espera a lista do proprietário (o card tracejado só existe nela).
    await expect(page.locator("button.pcard--new")).toBeVisible();
    const before = await cards(page).count();

    await page.locator(".corner").getByRole("button", { name: "Novo projeto" }).click();
    const d = page.getByRole("dialog", { name: "Novo projeto" });
    await expect(d.getByLabel("Título")).toBeFocused();
    await d.getByRole("button", { name: "Criar projeto" }).click();
    await expect(d).toContainText("O título precisa ter de 3 a 80 caracteres.");
    await d.getByLabel("Título").fill("Rascunho cancelado");
    await d.getByRole("button", { name: "Cancelar" }).click();
    await expect(d).toHaveCount(0);
    await page.reload();
    await expect(page.locator("button.pcard--new")).toBeVisible();
    await expect(cards(page)).toHaveCount(before);
    await expect(page.getByText("Rascunho cancelado")).toHaveCount(0);

    // Pelo card tracejado, desta vez criando.
    await page.locator("button.pcard--new").click();
    await d.getByLabel("Título").fill("Projeto E2E");
    await d.getByLabel("Descrição").fill("Criado pelo teste.");
    await d.getByRole("radio", { name: "Camadas" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(d.getByRole("radio", { name: "Rede" })).toHaveAttribute("aria-checked", "true");
    await d.getByLabel("Tecnologias").fill("Kafka");
    await page.keyboard.press("Enter");
    await expect(d.locator(".chip", { hasText: "Kafka" })).toBeVisible();
    await d.getByRole("button", { name: "Criar projeto" }).click();

    await expect(page).toHaveURL(/\/projetos\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("status")).toContainText("Projeto criado — envie o vídeo");
    await expect(h1(page)).toHaveText("Projeto E2E");
    await expect(header(page).locator(".badge")).toHaveText(["Rascunho"]);
    await expect(page.getByText("Envie o vídeo do projeto")).toBeVisible();
  });

  test("2. lista do proprietário: rascunhos primeiro, até 2 badges e card tracejado; Início só publicados", async ({ page }) => {
    await page.getByRole("link", { name: "Projetos" }).first().click();
    await expect(page.locator("button.pcard--new")).toBeVisible();
    const titles = await cards(page).locator(".card-title").allInnerTexts();
    expect(titles.slice(0, 4)).toEqual([
      "Ingestão em Streaming",
      "Modelo Dimensional de Eventos",
      "Painel de Logística",
      "Detecção de Anomalias",
    ]);
    await expect(cards(page).nth(0).locator(".badge")).toHaveText(["Rascunho"]);
    await expect(cards(page).nth(1).locator(".badge")).toHaveText(["Rascunho", "Narração pronta"]);
    await expect(cards(page).nth(2).locator(".badge")).toHaveText(["Rascunho", "Falha no upload"]);
    await expect(cards(page).nth(3).locator(".badge")).toHaveText(["Rascunho", "Gerando"]);
    await expect(cards(page).filter({ hasText: "Midas Park" }).locator(".badge")).toHaveText(["Publicado", "Narração pronta"]);
    for (const c of await cards(page).all()) expect(await c.locator(".badge").count()).toBeLessThanOrEqual(2);
    await expect(page.locator(".grid3 > :last-child")).toHaveClass(/pcard--new/);

    await page.getByRole("link", { name: "Início" }).click();
    await expect(page.locator("a.pcard")).toHaveCount(3);
    await expect(page.locator("a.pcard .badge")).toHaveCount(0);
    await expect(page.getByText("Ingestão em Streaming")).toHaveCount(0);
  });

  test("3 e 4. editar, contadores, 10 ícones e salvar; cabeçalho reflete o salvo", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await expect(h1(page)).toHaveText("Ingestão em Streaming");
    await expect(page.getByRole("radiogroup", { name: "Ícone" }).getByRole("radio")).toHaveCount(10);

    await page.getByLabel("Título").fill("Ingestão em Tempo Real");
    await expect(page.locator("#pf-title-count")).toHaveText("22/80");
    await page.getByLabel("Descrição").fill("Eventos de clique chegando via Kafka.");
    await page.getByRole("radio", { name: "Foguete" }).click();
    await page.getByLabel("Tecnologias").fill("Kafka, Flink");
    await expect(page.locator("#pf-tech .chip")).toHaveText(["Kafka", "Flink"]);
    await page.getByLabel("Tecnologias").fill("kafka");
    await page.keyboard.press("Enter");
    await expect(page.locator("#pf-tech")).toContainText("já está na lista");
    await page.getByLabel("Tecnologias").fill("");
    await page.getByLabel("Direcionamento técnico para a IA").fill("Destacar a latência.");

    // Antes de salvar, o cabeçalho mostra o salvo.
    await expect(h1(page)).toHaveText("Ingestão em Streaming");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");
    await expect(h1(page)).toHaveText("Ingestão em Tempo Real");
    await expect(header(page).locator(".lead")).toHaveText("Eventos de clique chegando via Kafka.");

    // Especificação técnica pelo editor com prévia.
    await page.getByRole("button", { name: "Adicionar especificação" }).click();
    await page.getByLabel("Especificação técnica (Markdown)").fill("## Arquitetura\nKafka → Flink → S3.");
    await page.getByRole("tab", { name: "Pré-visualizar" }).click();
    await expect(page.locator(".mdedit__preview").getByRole("heading", { name: "Arquitetura" })).toBeVisible();
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");

    await page.reload();
    await expect(h1(page)).toHaveText("Ingestão em Tempo Real");
    await expect(page.getByRole("radio", { name: "Foguete" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("region", { name: "Especificação técnica" })).toContainText("Kafka → Flink → S3.");
  });

  test("3b. título inválido não salva e aponta o campo", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await page.getByLabel("Título").fill("ab");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Corrija os campos destacados");
    await expect(page.getByLabel("Título")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Título")).toBeFocused();
  });

  test("5. alterações não salvas: aviso ao sair, com 'Ficar' e 'Descartar'", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await page.getByLabel("Título").fill("Título não salvo");
    await page.getByRole("link", { name: "Sobre" }).click();
    const d = page.getByRole("dialog", { name: "Descartar alterações?" });
    await expect(d).toBeVisible();
    await d.getByRole("button", { name: "Ficar" }).click();
    await expect(page).toHaveURL(new RegExp(ID.vazio));
    await expect(page.getByLabel("Título")).toHaveValue("Título não salvo");

    await page.getByRole("link", { name: "Sobre" }).click();
    await d.getByRole("button", { name: "Descartar" }).click();
    await expect(page).toHaveURL(/\/sobre$/);
  });

  test("6. publicar incompleto: pendências com link para cada campo ou painel", async ({ page }) => {
    await page.goto(`/projetos/${ID.vazio}`);
    await page.getByRole("button", { name: "Publicar" }).click();
    const list = page.getByRole("alert").filter({ hasText: "Ainda falta para publicar" });
    await expect(list).toBeVisible();
    await expect(list).toContainText("Descrição de 1 a 280 caracteres.");
    await expect(list).toContainText("De 1 a 8 tecnologias.");
    await expect(list).toContainText("Vídeo enviado e pronto.");
    await expect(list).toContainText("Apresentação técnica gerada ou escrita.");
    await list.getByRole("button", { name: "Ir para a descrição" }).click();
    await expect(page.getByLabel("Descrição")).toBeFocused();
    await list.getByRole("button", { name: "Ir para a Narração IA" }).click();
    await expect(page.locator("#narration-panel")).toBeFocused();
    await expect(header(page).locator(".badge")).toHaveText(["Rascunho"]);
  });

  test("7 e 8. publicar completo (aviso de 'Pontos a confirmar'), visitante vê; despublicar some", async ({ page, context }) => {
    await page.goto(`/projetos/${ID.pronto}`);
    await expect(h1(page)).toHaveText("Modelo Dimensional de Eventos");
    // O proprietário vê o texto completo, com "Pontos a confirmar".
    await expect(page.getByRole("region", { name: "Narração IA" })).toContainText("Confirmar o volume diário de eventos.");

    await page.getByRole("button", { name: "Publicar" }).click();
    await expect(page.getByRole("status")).toContainText("Projeto publicado");
    await expect(page.getByRole("status")).toContainText("Pontos a confirmar");
    await expect(header(page).locator(".badge").first()).toHaveText("Publicado");
    await expect(page.getByRole("button", { name: "Despublicar" })).toBeVisible();

    // Visitante (outra aba, sem sessão) vê o projeto publicado, sem "Pontos a confirmar".
    const visitor = await context.newPage();
    await visitor.goto("/projetos");
    await expect(visitor.locator(".corner").getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(visitor.locator("a.pcard", { hasText: "Modelo Dimensional de Eventos" })).toBeVisible();
    await visitor.locator("a.pcard", { hasText: "Modelo Dimensional de Eventos" }).click();
    await expect(visitor.getByText("Confirmar o volume diário de eventos.")).toHaveCount(0);

    await page.getByRole("button", { name: "Despublicar" }).click();
    const d = page.getByRole("dialog", { name: "Despublicar projeto?" });
    await expect(d).toContainText("O projeto deixa de aparecer para visitantes.");
    await d.getByRole("button", { name: "Despublicar" }).click();
    await expect(header(page).locator(".badge").first()).toHaveText("Rascunho");

    await visitor.goto("/projetos");
    await expect(visitor.locator("a.pcard").first()).toBeVisible();
    await expect(visitor.locator("a.pcard", { hasText: "Modelo Dimensional de Eventos" })).toHaveCount(0);
  });

  test("9. excluir: confirmação irreversível; cancelar não muda; confirmar volta a Projetos", async ({ page }) => {
    await page.goto(`/projetos/${ID.falha}`);
    await expect(h1(page)).toHaveText("Painel de Logística");
    await page.getByRole("button", { name: "Excluir" }).click();
    const d = page.getByRole("dialog", { name: "Excluir projeto?" });
    await expect(d).toContainText("irreversível e apaga o vídeo, a apresentação e o áudio");
    await expect(d.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await d.getByRole("button", { name: "Cancelar" }).click();
    await expect(d).toHaveCount(0);
    await expect(h1(page)).toHaveText("Painel de Logística");

    await page.getByRole("button", { name: "Excluir" }).click();
    await d.getByRole("button", { name: "Excluir" }).click();
    await expect(page).toHaveURL(/\/projetos$/);
    await expect(page.getByRole("status")).toContainText("Projeto excluído");
    await expect(page.locator("button.pcard--new")).toBeVisible();
    await expect(page.locator("a.pcard", { hasText: "Painel de Logística" })).toHaveCount(0);
  });

  test("10. processamento em andamento: publicar e excluir indisponíveis com o motivo", async ({ page }) => {
    await page.goto(`/projetos/${ID.gerando}`);
    await expect(h1(page)).toHaveText("Detecção de Anomalias");
    const publish = page.getByRole("button", { name: "Publicar" });
    const remove = page.getByRole("button", { name: "Excluir" });
    await expect(publish).toBeDisabled();
    await expect(remove).toBeDisabled();
    const reasonId = await publish.getAttribute("aria-describedby");
    expect(reasonId).toBeTruthy();
    await expect(page.locator(`#${reasonId}`)).toHaveText("Espere o processamento terminar.");
    await expect(remove).toHaveAttribute("aria-describedby", reasonId ?? "");
    await expect(page.getByRole("button", { name: "Salvar alterações" })).toBeEnabled();
  });

  test("sem rolagem horizontal em 320 px no estúdio", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/projetos/${ID.pronto}`);
    await expect(page.getByRole("button", { name: "Salvar alterações" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("US3 cenário 7 com edição (FR-026)", () => {
  test("sessão expira durante a edição: login abre, o campo editado continua e a ação pode ser repetida", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-11-29T12:00:00Z") });
    await login(page);
    await page.goto(`/projetos/${ID.vazio}`);
    await page.getByLabel("Título").fill("Editado antes de expirar");

    await page.clock.fastForward("02:00:01");
    await expect(page.getByRole("status")).toContainText("Sua sessão terminou");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
    await expect(d).toBeVisible();
    await expect(page.getByLabel("Título")).toHaveValue("Editado antes de expirar");

    await d.getByLabel("Usuário").fill("dev");
    await d.getByLabel("Senha").fill("dev-nocturne");
    await d.getByRole("button", { name: "Entrar" }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByLabel("Título")).toHaveValue("Editado antes de expirar");
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByRole("status")).toContainText("Alterações salvas");
    await expect(h1(page)).toHaveText("Editado antes de expirar");
  });
});
