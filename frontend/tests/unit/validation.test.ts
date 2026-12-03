import { describe, expect, it } from "vitest";
import type { ProjectPrivate } from "@/api/types";
import {
  LIMITS,
  diffPatch,
  formFromProject,
  validateAiContext,
  validateDescription,
  validateForm,
  validateNarrationText,
  validateTechItem,
  validateTechnicalSpec,
  validateTechnologies,
  validateTitle,
} from "@/lib/validation";

const x = (n: number) => "x".repeat(n);

describe("limites (data-model §7, D-13)", () => {
  it("valores", () => {
    expect(LIMITS).toMatchObject({
      titleMin: 3,
      titleMax: 80,
      descriptionMax: 280,
      technologiesMax: 8,
      techMax: 40,
      aiContextMax: 5000,
      technicalSpecMax: 50000,
      narrationMax: 12000,
    });
  });
});

describe("título: 3–80, sem espaços nas pontas", () => {
  it("aceita 3 e 80", () => {
    expect(validateTitle("abc")).toBeNull();
    expect(validateTitle(x(80))).toBeNull();
  });
  it("recusa vazio, 2 e 81", () => {
    expect(validateTitle("")).toMatch(/3 a 80/);
    expect(validateTitle("ab")).toMatch(/3 a 80/);
    expect(validateTitle(x(81))).toMatch(/3 a 80/);
  });
  it("conta sem os espaços das pontas", () => {
    expect(validateTitle("  ab  ")).toMatch(/3 a 80/);
    expect(validateTitle("  abc  ")).toBeNull();
  });
});

describe("descrição: 0–280 no rascunho, 1–280 para publicar", () => {
  it("rascunho", () => {
    expect(validateDescription("")).toBeNull();
    expect(validateDescription(x(280))).toBeNull();
    expect(validateDescription(x(281))).toMatch(/280/);
  });
  it("publicar", () => {
    expect(validateDescription("", { forPublish: true })).toMatch(/descrição/i);
    expect(validateDescription("a", { forPublish: true })).toBeNull();
  });
});

describe("tecnologias: 0–8 itens de 1–40, sem repetição; 1–8 para publicar", () => {
  it("lista", () => {
    expect(validateTechnologies([])).toBeNull();
    expect(validateTechnologies(Array.from({ length: 8 }, (_, i) => `t${i}`))).toBeNull();
    expect(validateTechnologies(Array.from({ length: 9 }, (_, i) => `t${i}`))).toMatch(/8/);
    expect(validateTechnologies(["Python", "python"])).toMatch(/repetid/i);
    expect(validateTechnologies([x(41)])).toMatch(/40/);
    expect(validateTechnologies([], { forPublish: true })).toMatch(/1 a 8/);
  });
  it("item novo", () => {
    expect(validateTechItem("Spark", ["Python"])).toBeNull();
    expect(validateTechItem("  ", ["Python"])).toMatch(/vazia/i);
    expect(validateTechItem(x(41), [])).toMatch(/40/);
    expect(validateTechItem("PYTHON", ["Python"])).toMatch(/já está/i);
    expect(validateTechItem("Nova", Array.from({ length: 8 }, (_, i) => `t${i}`))).toMatch(/8/);
  });
});

describe("textos longos", () => {
  it("ai_context até 5.000", () => {
    expect(validateAiContext(x(5000))).toBeNull();
    expect(validateAiContext(x(5001))).toMatch(/5\.000/);
  });
  it("especificação até 50.000", () => {
    expect(validateTechnicalSpec(x(50000))).toBeNull();
    expect(validateTechnicalSpec(x(50001))).toMatch(/50\.000/);
  });
  it("apresentação até 12.000; não vazia para publicar", () => {
    expect(validateNarrationText(x(12000))).toBeNull();
    expect(validateNarrationText(x(12001))).toMatch(/12\.000/);
    expect(validateNarrationText("  ", { forPublish: true })).toMatch(/apresentação/i);
  });
});

const project: ProjectPrivate = {
  id: "00000000-0000-4000-8000-000000000001",
  icon: "layers",
  title: "Projeto antigo",
  description: x(300), // valor antigo acima do limite
  technologies: ["Python"],
  technical_spec: null,
  duration_seconds: null,
  video_url: null,
  thumbnail_url: null,
  narration: { text: null, audio_url: null },
  published_at: null,
  status: "draft",
  upload_status: "empty",
  ai_context: "contexto",
  video: null,
  narration_status: "pending",
  narration_error: null,
  narration_generated_at: null,
  audio_status: "none",
  audio_error: null,
  created_at: "2026-11-28T00:00:00Z",
  updated_at: "2026-11-28T00:00:00Z",
};

describe("valores antigos fora do limite", () => {
  it("aparecem inteiros e marcados como erro, sem truncar", () => {
    const form = formFromProject(project);
    expect(form.description).toHaveLength(300);
    expect(validateForm(form).description).toMatch(/280/);
  });
});

describe("diffPatch: só os campos alterados", () => {
  it("sem mudanças → objeto vazio", () => {
    expect(diffPatch(project, formFromProject(project))).toEqual({});
  });
  it("envia só o que mudou, com título sem espaços nas pontas", () => {
    const form = { ...formFromProject(project), title: "  Novo título  ", icon: "rocket" as const };
    expect(diffPatch(project, form)).toEqual({ title: "Novo título", icon: "rocket" });
  });
  it("tecnologias: compara a lista", () => {
    expect(diffPatch(project, { ...formFromProject(project), technologies: ["Python"] })).toEqual({});
    expect(diffPatch(project, { ...formFromProject(project), technologies: ["Python", "SQL"] })).toEqual({
      technologies: ["Python", "SQL"],
    });
  });
  it("limpar ai_context/technical_spec envia null; vazio que já era null não envia", () => {
    expect(diffPatch(project, { ...formFromProject(project), ai_context: "" })).toEqual({ ai_context: null });
    expect(diffPatch(project, { ...formFromProject(project), technical_spec: "" })).toEqual({});
    expect(diffPatch(project, { ...formFromProject(project), technical_spec: "## A" })).toEqual({ technical_spec: "## A" });
  });
});
