/**
 * Tipos dos arquivos de conteúdo estático (contracts/content-schema.md).
 * Validados no build por scripts/check-content.mjs; aqui só a forma, para o TypeScript.
 */
import type { IconName } from "@/components/ui/Icon";

export interface ImageRef {
  /** Caminho em `public/` (ex.: "/avatar.webp"). */
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface Profile {
  name: string;
  fullName: string;
  shortName: string;
  firstName: string;
  role: string;
  sidebarRole: string;
  heroLead: string;
  age?: number;
  city?: string;
  photo: ImageRef;
  /** Currículo em PDF (FR-009); sem ele, "Baixar Currículo" não aparece. */
  cv?: { src: string; fileName: string };
}

export interface Competency {
  icon: IconName;
  label: string;
}

/** `work` = experiência profissional; `education` = formação (acadêmica, técnica ou de idioma). */
export type ExperienceKind = "work" | "education";

export interface ExperienceItem {
  kind: ExperienceKind;
  period: string;
  title: string;
  organization: string;
  /** Exibido junto ao período (ex.: "Petrópolis, RJ"). */
  location?: string;
  summary: string;
  /** No máximo um item com `true` (validado no build). */
  current: boolean;
}

export interface SkillGroup {
  name: string;
  items: string[];
}

export interface AboutLink {
  icon: IconName;
  label: string;
  meta: string;
  /** `https` (abre em nova aba) ou rota pública interna começando com "/" (mesma aba). */
  url: string;
}

export interface About {
  summary: string;
  links: AboutLink[];
}

export type ContactKind = "linkedin" | "github" | "email";
export interface ContactChannel {
  kind: ContactKind;
  label: string;
  /** `https` ou `mailto:`. */
  url: string;
}

export interface Contact {
  title: string;
  lead: string;
  channels: ContactChannel[];
}

export type SocialKind = "linkedin" | "github" | "site";
export interface SocialLink {
  kind: SocialKind;
  url: string;
  /** Usado como `aria-label`. */
  label: string;
}

export interface Site {
  title: string;
  description: string;
  projectsLead: string;
  /** Texto de apoio da página Certificações (opcional). */
  certificationsLead?: string;
}
