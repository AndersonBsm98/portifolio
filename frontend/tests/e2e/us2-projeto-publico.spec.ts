/**
 * US2 — Visitante assiste ao projeto, lê a apresentação técnica e ouve o áudio
 * (spec.md, cenários 1–8; SC-002; tasks.md T057). Modo mock (ids do seed).
 */
import { expect, test, type Page } from "@playwright/test";

const isMock = process.env.E2E_API !== "real";
test.skip(!isMock, "usa os projetos do seed do mock");

const MIDAS = "/projetos/2d9f5e3a-7c4b-4eaf-9f63-8b4c0d5e1a23"; // vídeo, apresentação, áudio, especificação
const LAKEHOUSE = "/projetos/0b7d3c1e-5a2f-4c8e-9d41-6f2a8b3c9e01"; // sem áudio e sem especificação
const VENDAS = "/projetos/1c8e4d2f-6b3a-4d9f-8e52-7a3b9c4d0f12"; // sem apresentação; vídeo vertical (mock)
const MONITORAMENTO = "/projetos/3eaf6f4b-8d5c-4fb0-8a74-9c5d1e6f2b34"; // vídeo quadrado (mock)
const RASCUNHO = "/projetos/6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67";

const narration = (page: Page) => page.getByRole("region", { name: "Narração IA" });
const spec = (page: Page) => page.getByRole("region", { name: "Especificação técnica" });

test.describe("US2 — página pública do projeto", () => {
  test("1. mostra voltar, cabeçalho, vídeo, detalhes, narração e especificação", async ({ page }) => {
    await page.goto(MIDAS);
    await expect(page.getByRole("link", { name: "Projetos", exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Midas Park");
    await expect(page.locator(".phead .lead")).toHaveText("Ocupação de estacionamentos em tempo real.");
    await expect(page.locator(".phead .badge")).toHaveText("Narração pronta");
    await expect(page.getByRole("button", { name: "Reproduzir vídeo de Midas Park" })).toBeVisible();
    await expect(page.locator(".frame__time")).toContainText("02:47");
    await expect(page.locator(".frame__cover")).toBeVisible();
    const details = page.getByRole("region", { name: "Detalhes do projeto" });
    await expect(details.locator(".chip")).toHaveText(["Airflow", "Postgres", "Python", "Metabase"]);
    await expect(details).not.toContainText("Entre para editar");
    await expect(narration(page).locator(".aitag")).toHaveText("Narração IA");
    await expect(spec(page)).toBeVisible();
    await expect(page).toHaveTitle("Midas Park — Anderson Martins");
  });

  test("2. do Início ao play em até 3 cliques (SC-002), com capa e controles nativos", async ({ page }) => {
    await page.goto("/");
    await page.locator("a.pcard", { hasText: "Midas Park" }).click(); // 1
    await page.getByRole("button", { name: "Reproduzir vídeo de Midas Park" }).click(); // 2
    const video = page.locator("video");
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("controls", "");
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video).toHaveAttribute("src", /\.mp4|\/video/);
    // O play foi pedido (o evento `play` vem antes de qualquer download).
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused || v.error !== null)).toBe(true);
  });

  test("2b. play pelo teclado", async ({ page }) => {
    await page.goto(MIDAS);
    const play = page.getByRole("button", { name: "Reproduzir vídeo de Midas Park" });
    await play.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("video")).toBeFocused();
  });

  test("3. resumo inicial, expandir e recolher; sem 'Pontos a confirmar'", async ({ page }) => {
    await page.goto(MIDAS);
    const panel = narration(page);
    await expect(panel.getByRole("heading", { name: "Visão geral" })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Problema" })).toHaveCount(0);

    const toggle = panel.getByRole("button", { name: "Ler apresentação completa" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const controls = await toggle.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    await toggle.click();

    const collapse = panel.getByRole("button", { name: "Recolher" });
    await expect(collapse).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("heading", { name: "Problema" })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Destaques" })).toBeVisible();
    await expect(panel.locator(".md li", { hasText: "Airflow" })).toHaveCount(1);
    await expect(page.getByText("Pontos a confirmar")).toHaveCount(0);
    await expect(page.getByText("Confirmar a frequência de leitura dos sensores.")).toHaveCount(0);

    await collapse.click();
    await expect(panel.getByRole("heading", { name: "Problema" })).toHaveCount(0);
  });

  test("4. 'Ouvir voz' só com áudio; áudio e vídeo não tocam juntos", async ({ page }) => {
    await page.goto(LAKEHOUSE);
    await expect(narration(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Ouvir voz" })).toHaveCount(0);

    await page.goto(MIDAS);
    await page.getByRole("button", { name: "Ouvir voz" }).click();
    const player = page.getByRole("group", { name: "Áudio da apresentação de Midas Park" });
    await expect(player).toBeVisible();
    await expect(player.getByRole("button", { name: "Pausar áudio" })).toBeVisible();
    await expect(player.getByRole("slider", { name: "Posição do áudio" })).toBeVisible();
    await expect(player.getByRole("slider", { name: "Volume" })).toBeVisible();

    // Iniciar o vídeo pausa o áudio (FR-017).
    await page.getByRole("button", { name: "Reproduzir vídeo de Midas Park" }).click();
    await expect(player.getByRole("button", { name: "Tocar áudio" })).toBeVisible();
    await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.paused)).toBe(true);

    // E retomar o áudio pausa o vídeo.
    await player.getByRole("button", { name: "Tocar áudio" }).click();
    await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await player.getByRole("button", { name: "Pausar áudio" }).click();
    await expect(player.getByRole("button", { name: "Tocar áudio" })).toBeVisible();
  });

  test("5 e 8. especificação em Markdown seguro; links http(s) em nova aba", async ({ page }) => {
    await page.goto(MIDAS);
    const s = spec(page);
    await expect(s.getByRole("heading", { name: "Arquitetura" })).toBeVisible();
    await expect(s.locator("table td")).toHaveCount(4);
    const repo = s.getByRole("link", { name: "repositório" });
    await expect(repo).toHaveAttribute("target", "_blank");
    await expect(repo).toHaveAttribute("rel", "noopener noreferrer");
    await expect(s.getByRole("link", { name: "link inseguro" })).toHaveCount(0);
    await expect(s.getByText("link inseguro")).toBeVisible();
    await expect(s).toContainText("<script>alert(1)</script>");
    await expect(s.locator("script")).toHaveCount(0);
  });

  test("5b. sem especificação o painel some; sem apresentação o painel de narração some", async ({ page }) => {
    await page.goto(LAKEHOUSE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Data Lakehouse na AWS");
    await expect(spec(page)).toHaveCount(0);
    await page.goto(VENDAS);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pipeline de Vendas (ETL/ELT)");
    await expect(narration(page)).toHaveCount(0);
    await expect(page.locator(".phead .badge")).toHaveText("Publicado");
  });

  test("6. rascunho, inexistente e id inválido → 'Não encontrado' sem texto técnico", async ({ page }) => {
    for (const path of [RASCUNHO, "/projetos/00000000-0000-4000-8000-000000000000", "/projetos/nao-e-uuid"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Não encontrado");
      await expect(page.locator(".phead .overline")).toHaveText("Projeto");
      await expect(page).toHaveTitle("Não encontrado — Anderson Martins");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
      await expect(page.locator("main")).not.toContainText(/PROJECT_NOT_FOUND|404|Error/);
    }
  });

  test("sem rolagem horizontal em 320 px na página do projeto", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(MIDAS);
    await narration(page).getByRole("button", { name: "Ler apresentação completa" }).click();
    await expect(spec(page).locator("table")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("proporção do vídeo", () => {
  const CASES = [
    { name: "vertical", path: VENDAS, ratio: 0.563, title: "Pipeline de Vendas (ETL/ELT)" },
    { name: "quadrado", path: MONITORAMENTO, ratio: 1, title: "Monitoramento de Dados" },
    { name: "horizontal", path: MIDAS, ratio: 1.778, title: "Midas Park" },
  ];

  const frame = (page: Page) => page.locator(".frame.frame--fit");
  const dataRatio = async (page: Page) => Number(await frame(page).getAttribute("data-ratio"));

  for (const c of CASES) {
    test(`${c.name}: frame na proporção da capa antes e depois do play`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(c.path);
      await expect(frame(page)).toBeVisible();
      await expect.poll(() => dataRatio(page)).toBeCloseTo(c.ratio, 2);

      const cover = await page.locator(".frame__cover").boundingBox();
      expect(cover).not.toBeNull();
      expect(Math.abs(cover!.width / cover!.height - (await dataRatio(page)))).toBeLessThanOrEqual(0.02);

      // Caixa em coordenadas da página: o foco no <video> pode rolar a janela.
      const box = async () => {
        const b = await frame(page).boundingBox();
        expect(b).not.toBeNull();
        const scrollY = await page.evaluate(() => window.scrollY);
        return { ...b!, y: b!.y + scrollY };
      };
      const before = await box();
      expect(before.height).toBeLessThanOrEqual(900);
      if (c.name === "vertical") {
        const col = await page.locator(".proj > .col").first().boundingBox();
        expect(col).not.toBeNull();
        expect(Math.abs(before.x + before.width / 2 - (col!.x + col!.width / 2))).toBeLessThanOrEqual(2);
      }

      await page.getByRole("button", { name: `Reproduzir vídeo de ${c.title}` }).click();
      await expect(page.locator("video")).toBeVisible();
      await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState >= 1 || v.error !== null)).toBe(true);
      const after = await box();
      for (const k of ["x", "y", "width", "height"] as const) {
        expect(Math.abs(after[k] - before[k])).toBeLessThanOrEqual(1);
      }
    });

    test(`${c.name}: sem rolagem horizontal em 320 px`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(c.path);
      await expect.poll(() => dataRatio(page)).toBeCloseTo(c.ratio, 2);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(320);
    });
  }
});


/* ───────────── Feature 006 (T058): narração sincronizada na página pública ───────────── */

/** `speechSynthesis` falso: registra speak/cancel em `window.__speech`. `absent` simula navegador sem voz. */
function fakeSpeech(absent = false) {
  const w = window as unknown as Record<string, unknown>;
  if (absent) {
    Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true });
    return;
  }
  const log: Array<{ kind: string; text?: string }> = [];
  w.__speech = log;
  class Utterance {
    text: string;
    lang = "";
    rate = 1;
    volume = 1;
    voice: unknown = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  const synth = {
    speaking: false,
    getVoices: () => [{ lang: "pt-BR", name: "Voz falsa", default: true }],
    speak: (u: Utterance) => {
      log.push({ kind: "speak", text: u.text });
      synth.speaking = true;
    },
    cancel: () => {
      log.push({ kind: "cancel" });
      synth.speaking = false;
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance, configurable: true });
}

/** Simula o `<video>` tocando no tempo `t` (o vídeo do mock não é um arquivo real). */
async function videoAt(page: Page, t: number, paused = false, event = "timeupdate") {
  await page.locator("video").evaluate(
    (v: HTMLVideoElement, a: { t: number; paused: boolean; event: string }) => {
      Object.defineProperty(v, "currentTime", { get: () => a.t, configurable: true });
      Object.defineProperty(v, "paused", { get: () => a.paused, configurable: true });
      Object.defineProperty(v, "ended", { get: () => false, configurable: true });
      v.dispatchEvent(new Event(a.event));
    },
    { t, paused, event },
  );
}

const speechLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __speech: Array<{ kind: string; text?: string }> }).__speech);

/** No estúdio (mock): gera e aprova a narração segmentada do Lakehouse (publicado). */
async function approveSegmentedNarration(page: Page) {
  await page.clock.install({ time: new Date("2026-11-29T12:00:00Z") });
  await page.goto("/");
  await page.locator(".corner").getByRole("button", { name: "Entrar" }).click();
  const d = page.getByRole("dialog", { name: "Entrar no estúdio" });
  await d.getByLabel("Usuário").fill("dev");
  await d.getByLabel("Senha").fill("dev-nocturne");
  await d.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Novo projeto" })).toBeVisible();
  await page.goto(LAKEHOUSE);
  const panel = page.locator("#narration-panel");
  await panel.getByRole("button", { name: /Regerar|Narrar projeto com IA/ }).click();
  for (const ms of [12_000, 3_500, 3_500]) {
    await page.clock.fastForward(ms);
    await page.waitForTimeout(400);
  }
  await panel.getByRole("button", { name: "Aprovar e publicar narração" }).click();
  await expect(page.getByRole("status")).toContainText("Narração aprovada e publicada");
}

test.describe("Feature 006 — narração sincronizada (visitante)", () => {
  test("desligada ao abrir; ligar + play fala o trecho 1; pausar e desligar cancelam; sem rede", async ({ page, context }) => {
    await approveSegmentedNarration(page);
    const visitor = await context.newPage();
    await visitor.addInitScript(fakeSpeech);
    const requests: string[] = [];
    visitor.on("request", (r) => {
      if (/\/projects\/[^/]+\/narration/.test(new URL(r.url()).pathname)) requests.push(r.url());
    });
    await visitor.goto(LAKEHOUSE);

    const toggle = narration(visitor).getByRole("button", { name: "Ouvir narração" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    const first = (await narration(visitor).locator(".segtext p").first().textContent()) ?? "";
    expect(first.length).toBeGreaterThan(10);
    await expect(narration(visitor).getByRole("button", { name: "Ver trechos com horário" })).toBeVisible();

    await toggle.click();
    await expect(narration(visitor).getByRole("button", { name: "Narração ligada" })).toHaveAttribute("aria-pressed", "true");
    await visitor.getByRole("button", { name: /Reproduzir vídeo de/ }).click();
    await expect(visitor.locator("video")).toBeVisible();
    await videoAt(visitor, 0.3, false, "play");
    await videoAt(visitor, 0.4);
    await expect.poll(async () => (await speechLog(visitor)).filter((c) => c.kind === "speak").map((c) => c.text)).toContain(first);

    let before = (await speechLog(visitor)).length;
    await videoAt(visitor, 0.6, true, "pause");
    expect((await speechLog(visitor)).slice(before)).toContainEqual({ kind: "cancel" });

    await videoAt(visitor, 0.6, false, "play");
    await narration(visitor).getByRole("button", { name: "Narração ligada" }).click();
    before = (await speechLog(visitor)).length;
    await videoAt(visitor, 2.5); // entra no trecho 2 com a narração desligada
    const after = (await speechLog(visitor)).slice(before);
    expect(after.filter((c) => c.kind === "speak")).toHaveLength(0);

    expect(requests).toEqual([]);
  });

  test("sem speechSynthesis: botão ausente e texto visível", async ({ page, context }) => {
    await approveSegmentedNarration(page);
    const visitor = await context.newPage();
    await visitor.addInitScript(fakeSpeech, true);
    await visitor.goto(LAKEHOUSE);
    await expect(narration(visitor).locator(".segtext p").first()).toBeVisible();
    await expect(narration(visitor).getByRole("button", { name: /Ouvir narração|Narração ligada/ })).toHaveCount(0);
  });

  test("narração antiga em Markdown: como antes, sem controle de voz sincronizada", async ({ page }) => {
    await page.addInitScript(fakeSpeech);
    await page.goto(MIDAS);
    await expect(narration(page).getByRole("button", { name: "Ouvir narração" })).toHaveCount(0);
    await expect(narration(page).getByRole("button", { name: "Ler apresentação completa" })).toBeVisible();
    await expect(narration(page).getByRole("button", { name: "Ouvir voz" })).toBeVisible();
  });
});
