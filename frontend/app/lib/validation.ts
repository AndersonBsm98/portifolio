/**
 * Limites e validação dos formulários do estúdio (data-model §7, D-13; FR-032, FR-033).
 * Valores antigos acima do limite nunca são cortados: aparecem inteiros e com erro.
 */
import type { ProjectIcon, ProjectPrivate, ProjectUpdate } from "@/api/types";

const envNarrationMax = Number(import.meta.env.VITE_NARRATION_TEXT_MAX_CHARS);

export const LIMITS = {
  titleMin: 3,
  titleMax: 80,
  descriptionMax: 280,
  technologiesMax: 8,
  techMax: 40,
  aiContextMax: 5000,
  technicalSpecMax: 50000,
  narrationMax: Number.isFinite(envNarrationMax) && envNarrationMax > 0 ? envNarrationMax : 12000,
} as const;

/** Conta caracteres como o usuário vê (pontos de código, não unidades UTF-16). */
export const charCount = (s: string): number => [...s].length;
const fmt = (n: number) => n.toLocaleString("pt-BR");
const key = (s: string) => s.trim().toLocaleLowerCase("pt-BR");

export interface PublishOpts {
  forPublish?: boolean;
}

export function validateTitle(value: string): string | null {
  const n = charCount(value.trim());
  return n < LIMITS.titleMin || n > LIMITS.titleMax
    ? `O título precisa ter de ${LIMITS.titleMin} a ${LIMITS.titleMax} caracteres.`
    : null;
}

export function validateDescription(value: string, { forPublish = false }: PublishOpts = {}): string | null {
  const n = charCount(value);
  if (n > LIMITS.descriptionMax) return `A descrição pode ter até ${LIMITS.descriptionMax} caracteres.`;
  if (forPublish && value.trim() === "") return "Escreva uma descrição para publicar.";
  return null;
}

export function validateTechnologies(list: readonly string[], { forPublish = false }: PublishOpts = {}): string | null {
  if (list.length > LIMITS.technologiesMax) return `Use no máximo ${LIMITS.technologiesMax} tecnologias.`;
  if (list.some((t) => charCount(t.trim()) < 1 || charCount(t.trim()) > LIMITS.techMax)) {
    return `Cada tecnologia precisa ter de 1 a ${LIMITS.techMax} caracteres.`;
  }
  if (new Set(list.map(key)).size !== list.length) return "Há tecnologias repetidas.";
  if (forPublish && list.length < 1) return `Informe de 1 a ${LIMITS.technologiesMax} tecnologias para publicar.`;
  return null;
}

/** Validação de um item antes de entrar na lista (TechInput). */
export function validateTechItem(item: string, current: readonly string[]): string | null {
  const t = item.trim();
  if (!t) return "A tecnologia não pode ficar vazia.";
  if (charCount(t) > LIMITS.techMax) return `Cada tecnologia pode ter até ${LIMITS.techMax} caracteres.`;
  if (current.some((c) => key(c) === key(t))) return `"${t}" já está na lista.`;
  if (current.length >= LIMITS.technologiesMax) return `Use no máximo ${LIMITS.technologiesMax} tecnologias.`;
  return null;
}

export function validateAiContext(value: string): string | null {
  return charCount(value) > LIMITS.aiContextMax
    ? `O direcionamento pode ter até ${fmt(LIMITS.aiContextMax)} caracteres.`
    : null;
}

export function validateTechnicalSpec(value: string): string | null {
  return charCount(value) > LIMITS.technicalSpecMax
    ? `A especificação pode ter até ${fmt(LIMITS.technicalSpecMax)} caracteres.`
    : null;
}

export function validateNarrationText(value: string, { forPublish = false }: PublishOpts = {}): string | null {
  if (charCount(value) > LIMITS.narrationMax) return `A apresentação pode ter até ${fmt(LIMITS.narrationMax)} caracteres.`;
  if (forPublish && value.trim() === "") return "Gere ou escreva a apresentação técnica.";
  return null;
}

/* ───────────── Formulário do projeto ───────────── */

export interface ProjectForm {
  title: string;
  description: string;
  icon: ProjectIcon;
  technologies: string[];
  ai_context: string;
  technical_spec: string;
}

export type ProjectFormField = keyof ProjectForm;
export type FormErrors = Partial<Record<ProjectFormField, string>>;

export function formFromProject(p: ProjectPrivate): ProjectForm {
  return {
    title: p.title,
    description: p.description ?? "",
    icon: p.icon,
    technologies: [...p.technologies],
    ai_context: p.ai_context ?? "",
    technical_spec: p.technical_spec ?? "",
  };
}

/** Erros de rascunho (o que impede salvar). */
export function validateForm(form: ProjectForm): FormErrors {
  const errors: FormErrors = {};
  const set = (f: ProjectFormField, e: string | null) => {
    if (e) errors[f] = e;
  };
  set("title", validateTitle(form.title));
  set("description", validateDescription(form.description));
  set("technologies", validateTechnologies(form.technologies));
  set("ai_context", validateAiContext(form.ai_context));
  set("technical_spec", validateTechnicalSpec(form.technical_spec));
  return errors;
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Texto opcional: "" vira `null` só se antes havia valor; igual → não envia. */
function optionalText(before: string | null, after: string): string | null | undefined {
  const prev = before ?? "";
  if (prev === after) return undefined;
  return after === "" ? null : after;
}

/** PATCH só com os campos alterados (contrato §2.3). */
export function diffPatch(original: ProjectPrivate, form: ProjectForm): ProjectUpdate {
  const patch: ProjectUpdate = {};
  const title = form.title.trim();
  if (title !== original.title) patch.title = title;
  if (form.description !== (original.description ?? "")) patch.description = form.description;
  if (form.icon !== original.icon) patch.icon = form.icon;
  const techs = form.technologies.map((t) => t.trim());
  if (!sameList(techs, original.technologies)) patch.technologies = techs;
  const ai = optionalText(original.ai_context, form.ai_context);
  if (ai !== undefined) patch.ai_context = ai;
  const spec = optionalText(original.technical_spec, form.technical_spec);
  if (spec !== undefined) patch.technical_spec = spec;
  return patch;
}
