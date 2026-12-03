#!/usr/bin/env node
/**
 * Extrai os ativos do protótipo (somente leitura) para frontend/public/ (tasks.md T008).
 *
 *  - hero.svg     ← constante MOUNT do protótipo (ilustração do hero), com xmlns acrescentado;
 *  - avatar.webp  ← window.__AV (JPEG em base64), convertido para WebP no Chromium do Playwright;
 *  - og.png       ← 1200×630 composto com o hero e o nome, renderizado no Chromium do Playwright;
 *  - favicon.svg  ← monograma "AM" no estilo .logo__am do protótipo.
 *
 * Não usa dependência nova: só Node e @playwright/test (já aprovado no plan.md).
 * As cores vêm do :root do protótipo (nenhum valor inventado).
 *
 * Uso: node scripts/extract-assets.mjs
 * Requer o Chromium do Playwright (npx playwright install chromium).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const FRONTEND = fileURLToPath(new URL("..", import.meta.url));
const PROTOTYPE = join(FRONTEND, "..", "frontendRef", "nocturne-prototipo-v2.html");
const PUBLIC = join(FRONTEND, "public");
mkdirSync(PUBLIC, { recursive: true });

const html = readFileSync(PROTOTYPE, "utf8");

/* ---------- tokens do :root do protótipo ---------- */
const rootMatch = html.match(/:root\{([^}]+)\}/);
if (!rootMatch) throw new Error(":root não encontrado no protótipo");
const tokens = Object.fromEntries(
  rootMatch[1]
    .split(";")
    .map((d) => d.split(/:(.*)/s))
    .filter(([k, v]) => k && v)
    .map(([k, v]) => [k.trim(), v.trim()]),
);
const rootCss = `:root{${rootMatch[1]}}`;

/* ---------- hero.svg (MOUNT) ---------- */
const start = html.indexOf("const MOUNT=`");
const end = html.indexOf("</svg>`;", start);
if (start === -1 || end === -1) throw new Error("constante MOUNT não encontrada no protótipo");
const literal = html.slice(start + "const MOUNT=".length, end + "</svg>`".length);
// O literal tem só uma expressão determinística (os dentes da serra); avaliá-lo reproduz o SVG exato.
const mount = new Function(`return ${literal};`)();
const heroSvg = mount
  .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="480" ')
  .replace(/\n/g, "\n");
writeFileSync(join(PUBLIC, "hero.svg"), `${heroSvg}\n`);
console.log("hero.svg      700×480");

/* ---------- favicon.svg (monograma AM) ---------- */
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
<rect width="64" height="64" rx="${parseInt(tokens["--radius-lg"], 10)}" fill="${tokens["--bg-sidebar"]}"/>
<text x="31" y="40" text-anchor="middle" font-family='"Lexend",system-ui,sans-serif' font-size="30" font-weight="600" font-style="italic" letter-spacing="-1.8" fill="${tokens["--ink"]}">AM</text>
<rect x="18" y="47" width="26" height="3" rx="1.5" fill="${tokens["--accent"]}"/>
</svg>
`;
writeFileSync(join(PUBLIC, "favicon.svg"), favicon);
console.log("favicon.svg   64×64");

/* ---------- avatar.webp e og.png (Chromium do Playwright) ---------- */
const avMatch = html.match(/window\.__AV="(data:image\/jpeg;base64,[^"]+)"/);
if (!avMatch) throw new Error("window.__AV não encontrado no protótipo");
const avatarDataUrl = avMatch[1];

const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage();

  // WebP no tamanho original do JPEG do protótipo.
  await page.setContent("<!doctype html><title>avatar</title>");
  const avatar = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    return { width: canvas.width, height: canvas.height, data: canvas.toDataURL("image/webp", 0.86) };
  }, avatarDataUrl);
  if (!avatar.data.startsWith("data:image/webp")) throw new Error("o navegador não gerou WebP");
  writeFileSync(join(PUBLIC, "avatar.webp"), Buffer.from(avatar.data.split(",")[1], "base64"));
  console.log(`avatar.webp   ${avatar.width}×${avatar.height}`);

  // og.png: hero à direita com o recorte diagonal do .hero__img e o nome à esquerda.
  await page.setViewportSize({ width: 1200, height: 630 });
  const fonts =
    "https://fonts.googleapis.com/css2?family=Lexend:wght@300..700&family=Geist+Mono:wght@400..600&display=swap";
  await page.setContent(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${fonts}">
<style>${rootCss}
*{box-sizing:border-box;margin:0}html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-sans)}
.img{position:absolute;top:0;right:0;width:56%;height:630px;clip-path:polygon(28% 0,100% 0,100% 100%,0 100%)}
.img svg{width:100%;height:100%;display:block}
.img::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,var(--bg) 0,transparent 40%)}
.txt{position:absolute;left:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:640px}
.am{font:600 40px/1 var(--font-sans);letter-spacing:-.06em;font-style:italic}
.bar{display:block;width:56px;height:4px;border-radius:var(--radius-sm);background:var(--accent);margin-top:28px}
.name{font:600 72px/78px var(--font-sans);letter-spacing:-.02em;margin-top:28px}
.role{font:500 38px/46px var(--font-sans);color:var(--accent-text);margin-top:8px}
.over{font:400 16px/20px var(--font-sans);letter-spacing:.32em;text-transform:uppercase;color:var(--ink-muted);margin-top:36px}
</style></head><body>
<div class="img">${mount}</div>
<div class="txt"><span class="am">AM</span><h1 class="name">Anderson Martins</h1><div class="role">Engenheiro de Dados</div><span class="bar"></span><div class="over">Portfólio</div></div>
</body></html>`,
    { waitUntil: "load" },
  );
  await page
    .evaluate(() => document.fonts.ready)
    .catch(() => console.warn("aviso: fontes do Google indisponíveis; og.png usa a pilha de fallback"));
  await page.screenshot({ path: join(PUBLIC, "og.png"), type: "png", clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log("og.png        1200×630");
} finally {
  await browser.close();
}
