/**
 * Narração segmentada no mock (feature 006, tasks.md T023). Os documentos ficam no próprio projeto
 * do banco simulado (campos internos, fora do tipo da API), para reiniciar junto com o cenário.
 * As regras repetem `backend/app/integrations/ai/narration.py` (data-model §3) no essencial.
 */
import type { ErrorDetail, NarrationDoc, NarrationWarning, ProjectPrivate, Segment } from "../types";

export interface MockNarrationFields {
  narration_draft?: NarrationDoc | null;
  narration_draft_updated_at?: string | null;
  narration_approved?: NarrationDoc | null;
  narration_approved_at?: string | null;
  narration_model?: string | null;
}

export type MockProject = ProjectPrivate & MockNarrationFields;

export const MOCK_MODEL = "gemini-3.5-flash-lite";
const END_TOLERANCE_S = 1.0;
const TEXT_MAX = 600;
const WPS_HIGH = 3.0;
const WPS_LOW = 1.0;
const MIN_COVERAGE = 0.7;

export function asMock(p: ProjectPrivate): MockProject {
  return p as MockProject;
}

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

const decimal = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function computeWarnings(doc: Pick<NarrationDoc, "segments" | "duration_seconds">): NarrationWarning[] {
  const warnings: NarrationWarning[] = [];
  doc.segments.forEach((s, i) => {
    const span = s.end - s.start;
    if (span <= 0) return;
    const wps = words(s.text) / span;
    if (wps > WPS_HIGH) {
      warnings.push({ code: "SPEECH_RATE_HIGH", segment_index: i, detail: `${decimal(wps)} palavras/s (meta 2,0–2,5; limite 3,0)` });
    } else if (wps < WPS_LOW) {
      warnings.push({ code: "SPEECH_RATE_LOW", segment_index: i, detail: `${decimal(wps)} palavras/s (meta 2,0–2,5; mínimo 1,0)` });
    }
  });
  const covered = doc.segments.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);
  if (doc.duration_seconds > 0 && covered / doc.duration_seconds < MIN_COVERAGE) {
    warnings.push({
      code: "LOW_COVERAGE",
      segment_index: null,
      detail: `a narração cobre ${Math.round((covered / doc.duration_seconds) * 100)}% do vídeo`,
    });
  }
  const seen = new Set<string>();
  doc.segments.forEach((s, i) => {
    const key = s.text.trim().toLowerCase();
    if (seen.has(key)) warnings.push({ code: "REPETITION", segment_index: i, detail: "texto repetido de outro trecho" });
    seen.add(key);
  });
  return warnings;
}

/** Narração de exemplo: 5 trechos para um vídeo de 42 s; o 1º é rápido demais (aviso de ritmo). */
export function sampleDocument(p: ProjectPrivate, generatedAt: string): NarrationDoc {
  // Linha do tempo fixa de 42 s (o vídeo da POC 005), qualquer que seja o vídeo do seed.
  const duration = 42;
  const t = (n: number) => n;
  const focus = (p.ai_context ?? "").replace(/#\S+/g, "").trim();
  const segments: Segment[] = [
    { start: 0, end: t(2), text: `Tela inicial do ${p.title}, com o acesso ao painel de operação.` },
    { start: t(2), end: t(11), text: p.description?.trim() || `O ${p.title} organiza o fluxo de dados do início ao fim, com regras claras de negócio.` },
    { start: t(11), end: t(22), text: "O painel mostra o estado atual dos registros e destaca o que precisa de atenção." },
    { start: t(22), end: t(33), text: focus || "Cada etapa valida os dados antes de seguir, e as regras de negócio ficam centralizadas no backend." },
    { start: t(33), end: t(41.5), text: "O resultado chega pronto para análise, com histórico e rastreabilidade." },
  ];
  const doc: NarrationDoc = {
    language: "pt-BR",
    duration_seconds: duration,
    segments,
    warnings: [],
    source: "generated",
    model: MOCK_MODEL,
    generated_at: generatedAt,
  };
  doc.warnings = computeWarnings(doc);
  return doc;
}

const clock = (n: number) => {
  const tenths = Math.round(n * 10);
  return `${String(Math.floor(tenths / 600)).padStart(2, "0")}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
};

/** Problemas da edição (contrato §3). `count` = número de trechos diferente do da base. */
export function validateEdit(base: NarrationDoc, segments: Segment[]): { count: boolean; details: ErrorDetail[] } {
  if (segments.length !== base.segments.length) {
    return { count: true, details: [{ field: "segments", issue: `a edição tem ${segments.length} trechos; a narração tem ${base.segments.length}` }] };
  }
  const details: ErrorDetail[] = [];
  const limit = base.duration_seconds + END_TOLERANCE_S;
  segments.forEach((s, i) => {
    const f = (name: string) => `segments[${i}].${name}`;
    if (!Number.isFinite(s.start) || s.start < 0) details.push({ field: f("start"), issue: "horário inválido" });
    if (!Number.isFinite(s.end) || s.end <= s.start) details.push({ field: f("end"), issue: "o fim deve ser depois do início" });
    else if (s.end > limit) details.push({ field: f("end"), issue: `depois do fim do vídeo (${clock(base.duration_seconds)})` });
    const prev = i > 0 ? segments[i - 1] : undefined;
    if (prev && s.start < prev.end) details.push({ field: f("start"), issue: "sobrepõe o trecho anterior" });
    const text = s.text ?? "";
    if (!text.trim()) details.push({ field: f("text"), issue: "texto vazio" });
    else if (text.length > TEXT_MAX) details.push({ field: f("text"), issue: `mais de ${TEXT_MAX} caracteres` });
    else if (/<[a-z/!][^>]*>/i.test(text)) details.push({ field: f("text"), issue: "o texto não pode ter HTML" });
  });
  return { count: false, details };
}

export function editedDocument(base: NarrationDoc, segments: Segment[]): NarrationDoc {
  const doc: NarrationDoc = {
    ...base,
    source: "edited",
    segments: segments.map((s) => ({ start: Math.round(s.start * 10) / 10, end: Math.round(s.end * 10) / 10, text: s.text.trim() })),
  };
  doc.warnings = computeWarnings(doc);
  return doc;
}

export function assembleText(doc: NarrationDoc | null | undefined): string {
  return doc ? doc.segments.map((s) => s.text.trim()).join("\n\n") : "";
}
