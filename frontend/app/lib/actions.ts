/**
 * Disponibilidade das ações do proprietário (data-model §3; FR-036). O motivo aparece como
 * `hint` acessível ao lado da ação indisponível.
 */
import type { ProjectPrivate } from "@/api/types";

export interface Availability {
  available: boolean;
  reason?: string;
}

export interface ProjectActionsAvailability {
  save: Availability;
  saveNarration: Availability;
  upload: Availability;
  narrate: Availability;
  editNarration: Availability;
  /** Aprovar a narração em revisão (feature 006). */
  approveNarration: Availability;
  generateAudio: Availability;
  publish: Availability;
  unpublish: Availability;
  remove: Availability;
}

const ok: Availability = { available: true };
const no = (reason: string): Availability => ({ available: false, reason });

const BUSY = "Espere o processamento terminar.";
const IN_PROGRESS = "Já existe um processamento em andamento.";
const GENERATING = "A narração está sendo gerada.";

/** Algum envio ou job em andamento. */
export function isBusy(p: ProjectPrivate): boolean {
  return p.upload_status === "uploading" || p.narration_status === "processing" || p.audio_status === "processing";
}

export function availableActions(p: ProjectPrivate): ProjectActionsAvailability {
  const busy = isBusy(p);
  const generating = p.narration_status === "processing";
  const hasText = Boolean(p.narration.text?.trim());

  return {
    save: ok,
    saveNarration: generating ? no(GENERATING) : ok,
    upload: busy ? no("Espere o processamento atual terminar.") : ok,
    // Feature 006: projeto publicado também gera; a geração só escreve o rascunho.
    narrate: busy ? no(IN_PROGRESS) : p.upload_status !== "ready" ? no("Envie o vídeo primeiro.") : ok,
    editNarration: generating ? no(GENERATING) : ok,
    approveNarration: generating ? no(GENERATING) : ok,
    generateAudio: !hasText
      ? no("Escreva ou gere a apresentação primeiro.")
      : generating || p.audio_status === "processing"
        ? no(IN_PROGRESS)
        : ok,
    publish: p.status === "published" ? no("O projeto já está publicado.") : busy ? no(BUSY) : ok,
    unpublish: p.status === "published" ? ok : no("O projeto não está publicado."),
    remove: busy ? no(BUSY) : ok,
  };
}
