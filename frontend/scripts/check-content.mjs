#!/usr/bin/env node
/**
 * Portão de conteúdo (tasks.md T039; contracts/content-schema.md; DV-13, NFR-009). Node puro.
 *
 * Valida frontend/app/content/*.json:
 *  - campos obrigatórios e tipos de cada arquivo;
 *  - URLs externas só `https:` (`mailto:` aceito só em contact.channels; rota pública interna
 *    começando com "/" aceita só em about.links);
 *  - experience: `kind` ∈ work/education, `location` opcional, no máximo um `current: true`;
 *  - ícones existentes no mapa `I` de app/components/ui/Icon.tsx;
 *  - imagens com width/height e arquivo presente em public/;
 *  - nenhum HTML nos textos;
 *  - com NODE_ENV=production (ou --production): nenhum texto de exemplo do protótipo.
 *    Fora disso, os textos de exemplo só geram aviso.
 *
 * Uso: node scripts/check-content.mjs [--production]   (npm run check:content)
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CONTENT = join(ROOT, "app", "content");
const PUBLIC = join(ROOT, "public");
const ICON_FILE = join(ROOT, "app", "components", "ui", "Icon.tsx");
const PRODUCTION = process.env.NODE_ENV === "production" || process.argv.includes("--production");

/** Textos de exemplo do protótipo que não podem ir para produção (DV-13). */
const PLACEHOLDERS = [
  "Empresa atual",
  "Empresa anterior",
  "Faculdade",
  "Exemplos — substitua pelas suas.",
  "linkedin.com/in/…",
  "github.com/…",
  "example.com",
  // Conteúdo antigo substituído na feature 003 (não pode voltar).
  "Bacharelado em Sistemas",
  "Sistemas de Informação",
  "Grafana",
  "Great Expectations",
];

/** Rotas públicas aceitas como link interno em `about.links[].url` (feature 003, R10). */
const PUBLIC_ROUTES = ["/", "/projetos", "/experiencia", "/habilidades", "/certificacoes", "/sobre", "/contato"];

const errors = [];
const warnings = [];

/* ---------- ícones ---------- */
function iconNames() {
  const src = readFileSync(ICON_FILE, "utf8");
  const start = src.indexOf("const I = {");
  const end = src.indexOf("} as const", start);
  if (start < 0 || end < 0) throw new Error("check:content — mapa de ícones não encontrado em Icon.tsx");
  const names = new Set();
  for (const m of src.slice(start, end).matchAll(/^\s{2}([A-Za-z][A-Za-z0-9]*):/gm)) names.add(m[1]);
  return names;
}
const ICONS = iconNames();

/* ---------- leitura ---------- */
function load(file) {
  const path = join(CONTENT, file);
  if (!existsSync(path)) {
    errors.push(`${file}: arquivo ausente`);
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    errors.push(`${file}: JSON inválido (${err.message})`);
    return undefined;
  }
}

/* ---------- validadores ---------- */
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const HTML = /<\/?[a-z][\s\S]*?>|&[a-z]+;|&#\d+;/i;

function text(where, value, { optional = false } = {}) {
  if (value === undefined && optional) return;
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${where}: texto obrigatório`);
    return;
  }
  if (HTML.test(value)) errors.push(`${where}: não pode conter HTML`);
}

function bool(where, value) {
  if (typeof value !== "boolean") errors.push(`${where}: booleano obrigatório`);
}

function list(where, value, { min = 1 } = {}) {
  if (!Array.isArray(value)) {
    errors.push(`${where}: lista obrigatória`);
    return [];
  }
  if (value.length < min) errors.push(`${where}: precisa de pelo menos ${min} item(ns)`);
  return value;
}

function obj(where, value) {
  if (!isObj(value)) {
    errors.push(`${where}: objeto obrigatório`);
    return {};
  }
  return value;
}

function url(where, value, { mailto = false, optional = false } = {}) {
  if (value === undefined && optional) return;
  if (typeof value !== "string") {
    errors.push(`${where}: URL obrigatória`);
    return;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    errors.push(`${where}: URL inválida (${value})`);
    return;
  }
  const ok = parsed.protocol === "https:" || (mailto && parsed.protocol === "mailto:");
  if (!ok) errors.push(`${where}: só ${mailto ? "https: ou mailto:" : "https:"} (recebido ${parsed.protocol})`);
}

function icon(where, value) {
  if (typeof value !== "string" || !ICONS.has(value)) errors.push(`${where}: ícone inexistente (${String(value)})`);
}

function oneOf(where, value, allowed) {
  if (!allowed.includes(value)) errors.push(`${where}: deve ser um de ${allowed.join(", ")} (recebido ${String(value)})`);
}

function publicFile(where, value) {
  if (typeof value !== "string" || !value.startsWith("/")) {
    errors.push(`${where}: caminho em public/ começando com "/"`);
    return;
  }
  if (!existsSync(join(PUBLIC, value.slice(1)))) errors.push(`${where}: arquivo public${value} não existe`);
}

function image(where, value) {
  const img = obj(where, value);
  publicFile(`${where}.src`, img.src);
  for (const dim of ["width", "height"]) {
    if (!Number.isInteger(img[dim]) || img[dim] <= 0) errors.push(`${where}.${dim}: inteiro positivo obrigatório`);
  }
  text(`${where}.alt`, img.alt);
}

/* ---------- arquivos ---------- */
const profile = load("profile.json");
if (profile !== undefined) {
  const p = obj("profile.json", profile);
  for (const k of ["name", "fullName", "shortName", "firstName", "role", "sidebarRole", "heroLead"]) text(`profile.${k}`, p[k]);
  if (p.age !== undefined && (!Number.isInteger(p.age) || p.age <= 0)) errors.push("profile.age: inteiro positivo");
  text("profile.city", p.city, { optional: true });
  image("profile.photo", p.photo);
  if (p.cv !== undefined) {
    const cv = obj("profile.cv", p.cv);
    publicFile("profile.cv.src", cv.src);
    text("profile.cv.fileName", cv.fileName);
    // Currículo de exemplo (public/curriculo.pdf gerado para desenvolvimento) não vai para produção.
    const cvPath = typeof cv.src === "string" ? join(PUBLIC, cv.src.slice(1)) : "";
    if (cvPath && existsSync(cvPath) && readFileSync(cvPath, "latin1").includes("substitua")) {
      (PRODUCTION ? errors : warnings).push(`profile.cv: ${cv.src} é o currículo de exemplo`);
    }
  }
}

const competencies = load("competencies.json");
if (competencies !== undefined) {
  list("competencies.json", competencies).forEach((c, i) => {
    const o = obj(`competencies[${i}]`, c);
    icon(`competencies[${i}].icon`, o.icon);
    text(`competencies[${i}].label`, o.label);
  });
}

const experience = load("experience.json");
if (experience !== undefined) {
  const items = list("experience.json", experience);
  items.forEach((e, i) => {
    const o = obj(`experience[${i}]`, e);
    oneOf(`experience[${i}].kind`, o.kind, ["work", "education"]);
    for (const k of ["period", "title", "organization", "summary"]) text(`experience[${i}].${k}`, o[k]);
    text(`experience[${i}].location`, o.location, { optional: true });
    bool(`experience[${i}].current`, o.current);
  });
  if (items.filter((e) => isObj(e) && e.current === true).length > 1) {
    errors.push("experience.json: no máximo um item com `current: true`");
  }
}

const skills = load("skills.json");
if (skills !== undefined) {
  list("skills.json", skills).forEach((g, i) => {
    const o = obj(`skills[${i}]`, g);
    text(`skills[${i}].name`, o.name);
    list(`skills[${i}].items`, o.items).forEach((s, j) => text(`skills[${i}].items[${j}]`, s));
  });
}

const about = load("about.json");
if (about !== undefined) {
  const a = obj("about.json", about);
  text("about.summary", a.summary);
  list("about.links", a.links, { min: 0 }).forEach((l, i) => {
    const o = obj(`about.links[${i}]`, l);
    icon(`about.links[${i}].icon`, o.icon);
    text(`about.links[${i}].label`, o.label);
    text(`about.links[${i}].meta`, o.meta);
    if (typeof o.url === "string" && o.url.startsWith("/")) {
      if (!PUBLIC_ROUTES.includes(o.url)) errors.push(`about.links[${i}].url: rota interna desconhecida (${o.url})`);
    } else {
      url(`about.links[${i}].url`, o.url);
    }
  });
}

const contact = load("contact.json");
if (contact !== undefined) {
  const c = obj("contact.json", contact);
  text("contact.title", c.title);
  text("contact.lead", c.lead);
  list("contact.channels", c.channels).forEach((ch, i) => {
    const o = obj(`contact.channels[${i}]`, ch);
    oneOf(`contact.channels[${i}].kind`, o.kind, ["linkedin", "github", "email"]);
    text(`contact.channels[${i}].label`, o.label);
    url(`contact.channels[${i}].url`, o.url, { mailto: true });
  });
}

const social = load("social.json");
if (social !== undefined) {
  list("social.json", social, { min: 0 }).forEach((s, i) => {
    const o = obj(`social[${i}]`, s);
    oneOf(`social[${i}].kind`, o.kind, ["linkedin", "github", "site"]);
    url(`social[${i}].url`, o.url);
    text(`social[${i}].label`, o.label);
  });
}

const site = load("site.json");
if (site !== undefined) {
  const s = obj("site.json", site);
  for (const k of ["title", "description", "projectsLead"]) text(`site.${k}`, s[k]);
  text("site.certificationsLead", s.certificationsLead, { optional: true });
}

/* ---------- textos de exemplo ---------- */
const all = { profile, competencies, experience, skills, about, contact, social, site };
function scan(path, value) {
  if (typeof value === "string") {
    for (const ph of PLACEHOLDERS) {
      if (value.includes(ph)) (PRODUCTION ? errors : warnings).push(`${path}: texto de exemplo "${ph}"`);
    }
  } else if (Array.isArray(value)) value.forEach((v, i) => scan(`${path}[${i}]`, v));
  else if (isObj(value)) for (const [k, v] of Object.entries(value)) scan(`${path}.${k}`, v);
}
for (const [name, value] of Object.entries(all)) if (value !== undefined) scan(name, value);

/* ---------- saída ---------- */
if (warnings.length) {
  console.warn(`check:content — ${warnings.length} texto(s) de exemplo (bloqueiam o build com NODE_ENV=production):`);
  for (const w of warnings) console.warn(`  aviso: ${w}`);
}
if (errors.length) {
  console.error(`check:content — ${errors.length} problema(s):`);
  for (const e of errors) console.error(`  erro: ${e}`);
  process.exit(1);
}
console.log(`check:content — ok${PRODUCTION ? " (produção)" : ""}.`);
