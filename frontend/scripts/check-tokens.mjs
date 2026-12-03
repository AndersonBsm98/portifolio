#!/usr/bin/env node
/**
 * Portão de tokens (Constituição, Princípio II; tasks.md T007). Node puro, sem dependência.
 *
 * Falha (exit 1) se encontrar em frontend/app/**\/*.{css,ts,tsx}, exceto app/styles/tokens.css:
 *  - cor hexadecimal (#rgb … #rrggbbaa);
 *  - rgb( / rgba( / hsl( / hsla(;
 *  - border-radius (ou borderRadius) com valor em px;
 *  - box-shadow (ou boxShadow) sem var( (exceto none/inherit/initial/unset);
 *  - font-family (ou fontFamily) ou o atalho font: sem var( (exceto inherit/initial/unset);
 *  - dangerouslySetInnerHTML;
 * e, em tokens.css e index.html, nomes de fonte diferentes de Lexend e Geist Mono
 * (as pilhas de fallback do sistema do protótipo são aceitas).
 *
 * Com --dist (rodado após o build): só verifica que o dist/ de produção não contém a marca
 * `mock/seed` do adaptador mock (tasks.md T033). Ignorado quando VITE_API_MODE=mock.
 *
 * Uso: node scripts/check-tokens.mjs [--dist]  (npm run check:tokens)
 */
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, relative, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const APP = join(ROOT, "app");
const TOKENS = join(APP, "styles", "tokens.css");
const INDEX_HTML = join(ROOT, "index.html");
const EXTS = new Set([".css", ".ts", ".tsx"]);
const DIST = join(ROOT, "dist");

/** dist/ de produção sem o mock (T033): a importação dinâmica de ./mock deve ter sido eliminada. */
if (process.argv.includes("--dist")) {
  if (process.env.VITE_API_MODE === "mock") {
    console.log("check:tokens --dist — ignorado (build com VITE_API_MODE=mock).");
    process.exit(0);
  }
  if (!existsSync(DIST)) {
    console.error("check:tokens --dist — dist/ não existe; rode o build antes.");
    process.exit(1);
  }
  const files = (function all(dir) {
    return readdirSync(dir).flatMap((n) => {
      const f = join(dir, n);
      return statSync(f).isDirectory() ? all(f) : [f];
    });
  })(DIST).filter((f) => /\.(js|mjs|html|map)$/.test(f));
  const leaks = files.filter((f) => readFileSync(f, "utf8").includes("mock/seed"));
  if (leaks.length) {
    console.error("check:tokens --dist — o adaptador mock entrou no build de produção:");
    for (const f of leaks) console.error(`  ${relative(ROOT, f).split(sep).join("/")}`);
    process.exit(1);
  }
  console.log(`check:tokens --dist — ok (${files.length} arquivo(s) sem o mock).`);
  process.exit(0);
}

/** Famílias aceitas: as do projeto e as pilhas de fallback do :root do protótipo. */
const BRAND_FONTS = new Set(["Lexend", "Geist Mono"]);
const FALLBACK_FONTS = new Set([
  "system-ui",
  "-apple-system",
  "Segoe UI",
  "sans-serif",
  "ui-monospace",
  "Menlo",
  "monospace",
]);
const CSS_KEYWORDS = /^(none|inherit|initial|unset|revert|revert-layer)$/i;

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (EXTS.has(extname(name))) out.push(full);
  }
  return out;
}

/** Remove comentários mantendo as quebras de linha (para reportar a linha certa). */
function stripComments(text, isScript) {
  const keepLines = (m) => m.replace(/[^\n]/g, " ");
  let out = text.replace(/\/\*[\s\S]*?\*\//g, keepLines);
  if (isScript) out = out.replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, pre) => pre + keepLines(m.slice(pre.length)));
  return out;
}

/** Valor de uma declaração CSS/TS a partir do índice após os dois-pontos. */
function declValue(line, start) {
  const rest = line.slice(start);
  const end = rest.search(/[;}]|,\s*[a-zA-Z]+\s*:/);
  return (end === -1 ? rest : rest.slice(0, end)).trim().replace(/^["'`]|["'`,]$/g, "").trim();
}

/** @type {{file:string,line:number,rule:string,text:string}[]} */
const problems = [];
const report = (file, line, rule, text) =>
  problems.push({ file: relative(ROOT, file).split(sep).join("/"), line, rule, text: text.trim().slice(0, 160) });

const RULES = [
  { rule: "cor hexadecimal literal", re: /(^|[^&\w])#[0-9a-fA-F]{3,8}\b/ },
  { rule: "cor rgb()/hsl() literal", re: /\b(rgba?|hsla?)\(/i },
  { rule: "dangerouslySetInnerHTML", re: /dangerouslySetInnerHTML/ },
];

for (const file of walk(APP)) {
  if (file === TOKENS) continue;
  const isScript = file.endsWith(".ts") || file.endsWith(".tsx");
  const lines = stripComments(readFileSync(file, "utf8"), isScript).split("\n");
  lines.forEach((line, i) => {
    const n = i + 1;
    for (const { rule, re } of RULES) if (re.test(line)) report(file, n, rule, line);

    for (const m of line.matchAll(/(border(?:-[a-z]+)*-radius|border(?:[A-Z][a-z]+)*Radius)\s*:/g)) {
      const v = declValue(line, m.index + m[0].length);
      if (/\d(\.\d+)?px\b/.test(v)) report(file, n, "border-radius em px (use --radius-*)", line);
    }
    for (const m of line.matchAll(/(box-shadow|boxShadow)\s*:/g)) {
      const v = declValue(line, m.index + m[0].length);
      if (v && !v.includes("var(") && !CSS_KEYWORDS.test(v)) report(file, n, "box-shadow sem var(--shadow-*)", line);
    }
    for (const m of line.matchAll(/(font-family|fontFamily|(?<![\w-])font)\s*:/g)) {
      const v = declValue(line, m.index + m[0].length);
      if (v && !v.includes("var(") && !CSS_KEYWORDS.test(v)) report(file, n, "fonte sem var(--font-*)", line);
    }
  });
}

/** Nomes de fonte em tokens.css: só Lexend, Geist Mono e os fallbacks do protótipo. */
if (existsSync(TOKENS)) {
  const lines = stripComments(readFileSync(TOKENS, "utf8"), false).split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/--font-[\w-]+\s*:\s*([^;}]+)/g)) {
      const families = (m[1] ?? "").split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""));
      for (const f of families) {
        if (!BRAND_FONTS.has(f) && !FALLBACK_FONTS.has(f)) report(TOKENS, i + 1, `fonte não aprovada: ${f}`, line);
      }
      if (!families.some((f) => BRAND_FONTS.has(f))) report(TOKENS, i + 1, "pilha sem Lexend/Geist Mono", line);
    }
  });
}

/** Famílias pedidas ao Google Fonts no index.html: só Lexend e Geist Mono. */
if (existsSync(INDEX_HTML)) {
  const lines = readFileSync(INDEX_HTML, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/[?&]family=([^:&"']+)/g)) {
      const f = decodeURIComponent((m[1] ?? "").replace(/\+/g, " "));
      if (!BRAND_FONTS.has(f)) report(INDEX_HTML, i + 1, `fonte não aprovada no index.html: ${f}`, line);
    }
    if (/dangerouslySetInnerHTML/.test(line)) report(INDEX_HTML, i + 1, "dangerouslySetInnerHTML", line);
  });
}

if (problems.length) {
  console.error(`check:tokens — ${problems.length} problema(s) encontrado(s):\n`);
  for (const p of problems) console.error(`  ${p.file}:${p.line}  [${p.rule}]\n    ${p.text}`);
  console.error("\nValores de cor, raio, sombra e fonte só em app/styles/tokens.css (Princípio II).");
  process.exit(1);
}
console.log("check:tokens — ok (nenhum valor literal fora de app/styles/tokens.css).");
