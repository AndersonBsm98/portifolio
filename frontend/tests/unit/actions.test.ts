import { describe, expect, it } from "vitest";
import type { ProjectPrivate } from "@/api/types";
import { availableActions } from "@/lib/actions";

function p(over: Partial<ProjectPrivate> = {}): ProjectPrivate {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    icon: "layers",
    title: "Projeto",
    description: "d",
    technologies: ["Python"],
    technical_spec: null,
    duration_seconds: 60,
    video_url: "/media/projects/x/video",
    thumbnail_url: null,
    narration: { text: "## Visão geral\nTexto", audio_url: null },
    published_at: null,
    status: "draft",
    upload_status: "ready",
    ai_context: null,
    video: null,
    narration_status: "completed",
    narration_error: null,
    narration_generated_at: null,
    audio_status: "none",
    audio_error: null,
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
    ...over,
  };
}

const BUSY = "Espere o processamento terminar.";
const IN_PROGRESS = "Já existe um processamento em andamento.";
const GENERATING = "A narração está sendo gerada.";

describe("availableActions (data-model §3)", () => {
  it("rascunho pronto, nada em processamento: tudo disponível (menos despublicar)", () => {
    const a = availableActions(p());
    expect(a.save).toEqual({ available: true });
    expect(a.saveNarration).toEqual({ available: true });
    expect(a.upload).toEqual({ available: true });
    expect(a.narrate).toEqual({ available: true });
    expect(a.editNarration).toEqual({ available: true });
    expect(a.generateAudio).toEqual({ available: true });
    expect(a.publish).toEqual({ available: true });
    expect(a.unpublish.available).toBe(false);
    expect(a.remove).toEqual({ available: true });
  });

  it("Salvar dados: sempre; só o texto da apresentação bloqueia durante a geração", () => {
    const a = availableActions(p({ narration_status: "processing" }));
    expect(a.save).toEqual({ available: true });
    expect(a.saveNarration).toEqual({ available: false, reason: GENERATING });
  });

  it("Enviar / trocar vídeo: não durante envio nem processamento", () => {
    expect(availableActions(p({ upload_status: "uploading" })).upload).toEqual({
      available: false,
      reason: "Espere o processamento atual terminar.",
    });
    expect(availableActions(p({ audio_status: "processing" })).upload.available).toBe(false);
    expect(availableActions(p({ upload_status: "empty" })).upload.available).toBe(true);
  });

  it("Narrar: precisa de vídeo pronto, rascunho e nada em processamento", () => {
    expect(availableActions(p({ upload_status: "empty" })).narrate).toEqual({
      available: false,
      reason: "Envie o vídeo primeiro.",
    });
    expect(availableActions(p({ upload_status: "failed" })).narrate.reason).toBe("Envie o vídeo primeiro.");
    // Feature 006: projeto publicado também gera (só o rascunho muda).
    expect(availableActions(p({ status: "published" })).narrate).toEqual({ available: true });
    expect(availableActions(p({ narration_status: "processing" })).narrate).toEqual({
      available: false,
      reason: IN_PROGRESS,
    });
    expect(availableActions(p({ upload_status: "uploading" })).narrate.reason).toBe(IN_PROGRESS);
  });

  it("Editar apresentação: não durante a geração", () => {
    expect(availableActions(p({ narration_status: "processing" })).editNarration).toEqual({
      available: false,
      reason: GENERATING,
    });
    expect(availableActions(p({ narration_status: "failed" })).editNarration.available).toBe(true);
  });

  it("Gerar áudio: texto não vazio e nada de narração/áudio em processamento", () => {
    expect(availableActions(p({ narration: { text: "  ", audio_url: null } })).generateAudio).toEqual({
      available: false,
      reason: "Escreva ou gere a apresentação primeiro.",
    });
    expect(availableActions(p({ narration: { text: null, audio_url: null } })).generateAudio.available).toBe(false);
    expect(availableActions(p({ audio_status: "processing" })).generateAudio).toEqual({
      available: false,
      reason: IN_PROGRESS,
    });
    expect(availableActions(p({ narration_status: "processing" })).generateAudio.available).toBe(false);
    expect(availableActions(p({ status: "published", audio_status: "outdated" })).generateAudio.available).toBe(true);
  });

  it("Publicar: rascunho e nada em processamento", () => {
    for (const over of [
      { upload_status: "uploading" as const },
      { narration_status: "processing" as const },
      { audio_status: "processing" as const },
    ]) {
      expect(availableActions(p(over)).publish).toEqual({ available: false, reason: BUSY });
    }
    expect(availableActions(p({ status: "published" })).publish).toEqual({
      available: false,
      reason: "O projeto já está publicado.",
    });
    // Pendências de conteúdo vêm do backend: um rascunho vazio pode tentar publicar.
    expect(availableActions(p({ upload_status: "empty", description: "" })).publish.available).toBe(true);
  });

  it("Despublicar: só publicado", () => {
    expect(availableActions(p({ status: "published" })).unpublish).toEqual({ available: true });
    expect(availableActions(p()).unpublish).toEqual({ available: false, reason: "O projeto não está publicado." });
  });

  it("Excluir: nada em envio ou processamento", () => {
    expect(availableActions(p({ upload_status: "uploading" })).remove).toEqual({ available: false, reason: BUSY });
    expect(availableActions(p({ narration_status: "processing" })).remove).toEqual({ available: false, reason: BUSY });
    expect(availableActions(p({ audio_status: "processing" })).remove).toEqual({ available: false, reason: BUSY });
    expect(availableActions(p({ status: "published" })).remove).toEqual({ available: true });
  });
});
