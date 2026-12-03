#!/usr/bin/env node
/**
 * Gera dist/sitemap.xml e dist/robots.txt com VITE_PUBLIC_SITE_URL (tasks.md T010).
 * Roda depois do `vite build`. Os arquivos de public/ ficam com o padrão de desenvolvimento
 * (http://localhost:5173) e são sobrescritos no dist/ com a URL do ambiente.
 *
 * Precedência da URL: variável do processo > .env.production > .env > padrão.
 * Projetos não entram no sitemap na V1 (contracts/routes.md §2).
 *
 * Uso: node scripts/build-sitemap.mjs [--out public]
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEFAULT_SITE_URL = "http://localhost:5173";

/** As 7 rotas fixas das páginas públicas (contracts/routes.md §1). */
export const ROUTES = ["/", "/projetos", "/experiencia", "/habilidades", "/certificacoes", "/sobre", "/contato"];

function readEnvFile(name) {
  const file = join(ROOT, name);
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

function siteUrl() {
  const raw =
    process.env.VITE_PUBLIC_SITE_URL ||
    readEnvFile(".env.production.local").VITE_PUBLIC_SITE_URL ||
    readEnvFile(".env.production").VITE_PUBLIC_SITE_URL ||
    readEnvFile(".env.local").VITE_PUBLIC_SITE_URL ||
    readEnvFile(".env").VITE_PUBLIC_SITE_URL ||
    DEFAULT_SITE_URL;
  const url = new URL(raw); // falha cedo se a URL for inválida
  return url.href.replace(/\/+$/, "");
}

const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemapXml(base) {
  const urls = ROUTES.map((r) => `  <url>\n    <loc>${xmlEscape(base + (r === "/" ? "/" : r))}</loc>\n  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export function robotsTxt(base) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`;
}

const outArg = process.argv.indexOf("--out");
const outDir = join(ROOT, outArg !== -1 ? process.argv[outArg + 1] : "dist");
mkdirSync(outDir, { recursive: true });
const base = siteUrl();
writeFileSync(join(outDir, "sitemap.xml"), sitemapXml(base));
writeFileSync(join(outDir, "robots.txt"), robotsTxt(base));
console.log(`sitemap.xml e robots.txt gerados em ${outDir} para ${base}`);
