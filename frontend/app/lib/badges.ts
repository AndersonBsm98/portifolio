/**
 * Regra única de badges (data-model §2; contrato §2.5; Constituição VI). Usada por cards,
 * cabeçalho do projeto e painéis — nenhum outro lugar decide badge de projeto.
 */
import type { BadgeTone } from "@/components/ui/Badge";
import type { IconName } from "@/components/ui/Icon";
import type { ProjectPrivate, ProjectPublic } from "@/api/types";

export interface BadgeSpec {
  label: string;
  tone: BadgeTone;
  icon?: IconName;
}

const DRAFT: BadgeSpec = { label: "Rascunho", tone: "neutral" };
const PUBLISHED: BadgeSpec = { label: "Publicado", tone: "success", icon: "check" };
const NARRATION_READY: BadgeSpec = { label: "Narração pronta", tone: "spark", icon: "zap" };

/** Badge de processamento: o primeiro que se aplicar, na ordem da tabela §2.1. */
function processingBadge(p: ProjectPrivate): BadgeSpec | null {
  if (p.upload_status === "uploading") return { label: "Processando", tone: "warning", icon: "clock" };
  if (p.narration_status === "processing") return { label: "Gerando", tone: "warning", icon: "clock" };
  if (p.upload_status === "failed") return { label: "Falha no upload", tone: "danger", icon: "alert" };
  if (p.narration_status === "failed") return { label: "Falha na narração", tone: "danger", icon: "alert" };
  if (p.narration_status === "completed") return NARRATION_READY;
  if (p.upload_status === "ready") return { label: "Vídeo pronto", tone: "success", icon: "check" };
  return null;
}

/** Proprietário: badge de publicação + no máximo um de processamento (até 2). */
export function ownerBadges(p: ProjectPrivate): BadgeSpec[] {
  const publication = p.status === "published" ? PUBLISHED : DRAFT;
  const processing = processingBadge(p);
  return processing ? [publication, processing] : [publication];
}

/** Visitante: um badge — "Narração pronta" quando há apresentação, senão "Publicado". */
export function visitorBadge(p: ProjectPublic): BadgeSpec {
  return p.narration !== null ? NARRATION_READY : PUBLISHED;
}
