"""Narração segmentada: esquema pedido ao Gemini, validação, documento persistido e edição.

Promovido da POC 004 (`tests/openrouter/narration.py`) e da POC 005 (`tests/gemini/checks.py`),
adaptado ao documento `Narration` da feature 006 (data-model §3). Funções puras, sem rede nem banco.
"""

from __future__ import annotations

import json
import re
import unicodedata
from datetime import datetime
from typing import Literal

END_TOLERANCE_S = 1.0
SEGMENT_TEXT_MAX = 600
WARN_WPS_HIGH = 3.0
WARN_WPS_LOW = 1.0
MIN_COVERAGE = 0.70
DOC_VERSION = 1
LANGUAGE = "pt-BR"

PT_LANG_CODES = {"pt-br", "pt_br", "pt"}
PT_WORDS = {"de", "que", "o", "a", "os", "as", "e", "do", "da", "dos", "das", "para", "com", "uma", "um", "em",
            "no", "na", "nos", "nas", "é", "são", "ao", "à", "pela", "pelo", "como", "mais", "seu", "sua", "também",
            "não", "por", "se", "este", "esta", "essa", "esse", "onde", "quando", "aplicação", "tela", "dados"}
EN_WORDS = {"the", "and", "of", "to", "is", "in", "on", "with", "for", "this", "that", "are", "a", "an", "it",
            "screen", "data", "user", "shows", "which", "from", "by", "as", "be", "can", "will"}

# Regras de tempo: uma falha nelas vira TIMESTAMPS_INCONSISTENT (contrato da API §7).
TIME_RULES = {"timestamp_format", "start_before_end", "chronological", "no_overlap", "within_duration"}

NARRATION_SCHEMA = {
    "type": "object",
    "required": ["scenes", "duration_seconds", "language", "segments"],
    "properties": {
        # Análise transitória (feature 008): vem antes dos trechos e nunca é salva nem registrada em log.
        "scenes": {
            "type": "array",
            "description": "Análise do vídeo, cena a cena e em ordem, feita antes de escrever os trechos.",
            "items": {
                "type": "object",
                "required": ["start", "end", "shows"],
                "properties": {
                    "start": {"type": "string", "pattern": r"^\d{2}:\d{2}$"},
                    "end": {"type": "string", "pattern": r"^\d{2}:\d{2}$"},
                    "shows": {"type": "string", "description": "O que está visível, sem credenciais nem dados "
                                                               "pessoais."},
                },
            },
        },
        "duration_seconds": {"type": "number"},
        "language": {"type": "string"},
        "segments": {
            "type": "array",
            "minItems": 1,
            "items": {
                "type": "object",
                "required": ["start", "end", "text"],
                "properties": {
                    "start": {"type": "string", "pattern": r"^\d{2}:\d{2}$"},
                    "end": {"type": "string", "pattern": r"^\d{2}:\d{2}$"},
                    "text": {"type": "string"},
                },
            },
        },
    },
}

_TS = re.compile(r"^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2}(?:\.\d+)?)\s*$")
_WORD = re.compile(r"[A-Za-zÀ-ÿ0-9]+(?:[-'][A-Za-zÀ-ÿ0-9]+)*")
_HTML_TAG = re.compile(r"</?[a-zA-Z][^>]*>")


# ---------------------------------------------------------------- tempo e palavras

def parse_timestamp(value) -> float:
    """Aceita 'MM:SS', 'HH:MM:SS' (com fração opcional) ou número de segundos ≥ 0."""
    if isinstance(value, bool):
        raise ValueError(f"timestamp inválido: {value!r}")
    if isinstance(value, (int, float)):
        if value < 0:
            raise ValueError(f"timestamp negativo: {value!r}")
        return float(value)
    match = _TS.match(str(value))
    if not match:
        raise ValueError(f"timestamp inválido: {value!r}")
    hours, minutes, seconds = match.groups()
    return int(hours or 0) * 3600 + int(minutes) * 60 + float(seconds)


def fmt_mmss(seconds: float) -> str:
    total = int(seconds)
    return f"{total // 60:02d}:{total % 60:02d}"


def fmt_clock(seconds: float) -> str:
    """'MM:SS.s', o formato exibido no editor."""
    tenths = round(max(0.0, seconds) * 10)
    return f"{tenths // 600:02d}:{(tenths % 600) / 10:04.1f}"


def words(text: str) -> list[str]:
    return _WORD.findall(text or "")


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def _fold(text: str) -> str:
    text = unicodedata.normalize("NFKD", str(text or "").lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _is_pt_br(text: str) -> bool:
    tokens = [w.lower() for w in words(text)]
    pt = sum(t in PT_WORDS for t in tokens)
    en = sum(t in EN_WORDS and t not in PT_WORDS for t in tokens)
    return pt > en and pt > 0


# ---------------------------------------------------------------- pedido

def format_instruction(real_duration: float) -> str:
    """Fecha o prompt: reforça formato, sincronia e idioma depois do direcionamento (research R7)."""
    return "\n".join([
        "Instruções de formato (obrigatórias):",
        f"- Duração real do vídeo: {real_duration:.2f} segundos.",
        f"- Use timestamps no formato MM:SS entre 00:00 e {fmt_mmss(real_duration)}; segmentos em ordem "
        "cronológica, sem sobreposição, cada um com início menor que o fim.",
        "- Preencha scenes (a análise do vídeo) antes de segments (a narração).",
        "- Use no máximo 2,5 palavras por segundo do segmento: 4 s → 10 palavras; 6 s → 15; 10 s → 25.",
        "- Quando o vídeo permitir, cada segmento dura pelo menos 4 s; junte cenas rápidas em um só.",
        "- Escreva em português do Brasil (language = \"pt-BR\").",
        '- Responda somente com este JSON: {"scenes": [{"start": "MM:SS", "end": "MM:SS", '
        '"shows": "..."}], "duration_seconds": <número>, "language": "pt-BR", '
        '"segments": [{"start": "MM:SS", "end": "MM:SS", "text": "..."}]}',
    ])


def extract_json(content: str) -> tuple[dict | None, Literal["direct", "fenced_block", "brace_slice", "failed"]]:
    text = (content or "").strip()

    def load(candidate: str):
        try:
            value = json.loads(candidate)
        except (json.JSONDecodeError, TypeError):
            return None
        return value if isinstance(value, dict) else None

    if (value := load(text)) is not None:
        return value, "direct"
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL | re.IGNORECASE)
    if fenced and (value := load(fenced.group(1).strip())) is not None:
        return value, "fenced_block"
    start, end = text.find("{"), text.rfind("}")
    if 0 <= start < end and (value := load(text[start:end + 1])) is not None:
        return value, "brace_slice"
    return None, "failed"


# ---------------------------------------------------------------- validação da resposta

def _check(rule: str, passed: bool, message: str, severity: str = "blocking") -> dict:
    return {"rule": rule, "passed": bool(passed), "severity": severity, "message": message}


def validate_all(raw: dict | None, real_duration: float, finish_reason: str | None) -> tuple[str, list[dict]]:
    """Regras bloqueantes da data-model §3 para a resposta do modelo. Devolve (passed|failed, checks)."""
    checks = [_check("json_valid", raw is not None,
                     "JSON extraído da resposta" if raw is not None else "a resposta não contém JSON válido")]
    if finish_reason not in (None, ""):
        checks.append(_check("not_truncated", finish_reason == "STOP", f"finish_reason={finish_reason}"))
    if raw is None:
        return "failed", checks

    segments = raw.get("segments")
    missing = [k for k, t in (("duration_seconds", (int, float)), ("language", str), ("segments", list))
               if not isinstance(raw.get(k), t) or isinstance(raw.get(k), bool)]
    seg_missing = [i for i, seg in enumerate(segments if isinstance(segments, list) else [])
                   if not isinstance(seg, dict) or any(k not in seg for k in ("start", "end", "text"))]
    checks.append(_check("required_fields", not missing and not seg_missing,
                         "campos obrigatórios presentes" if not missing and not seg_missing
                         else f"faltando ou inválidos: {missing} segmentos {seg_missing}"))
    has_segments = isinstance(segments, list) and len(segments) > 0
    checks.append(_check("has_segments", has_segments,
                         f"{len(segments)} segmento(s)" if has_segments else "nenhum segmento"))
    if not has_segments or seg_missing:
        return "failed", checks

    parsed: list[tuple[float, float] | None] = []
    bad = []
    for i, seg in enumerate(segments):
        try:
            parsed.append((parse_timestamp(seg["start"]), parse_timestamp(seg["end"])))
        except ValueError:
            parsed.append(None)
            bad.append(i)
    checks.append(_check("timestamp_format", not bad, "timestamps legíveis" if not bad
                         else f"timestamps ilegíveis nos segmentos {bad}"))
    checks += _time_checks([p for p in parsed if p is not None], real_duration)

    empty = [i for i, seg in enumerate(segments) if not normalize_text(seg.get("text"))]
    checks.append(_check("text_non_empty", not empty, "todos os textos têm conteúdo" if not empty
                         else f"texto vazio nos segmentos {empty}"))
    language = str(raw.get("language") or "").strip().lower()
    all_text = " ".join(str(seg.get("text") or "") for seg in segments)
    lang_ok = language in PT_LANG_CODES and _is_pt_br(all_text)
    checks.append(_check("language_pt_br", lang_ok, "texto em português do Brasil" if lang_ok
                         else f"idioma declarado '{raw.get('language')}' ou texto não parece pt-BR"))

    failed = any(not c["passed"] and c["severity"] == "blocking" for c in checks)
    return ("failed" if failed else "passed"), checks


def _time_checks(spans: list[tuple[float, float]], real_duration: float) -> list[dict]:
    wrong = [i for i, (s, e) in enumerate(spans) if not s < e]
    not_chrono = [i + 1 for i, ((ps, _), (cs, _)) in enumerate(zip(spans, spans[1:])) if cs < ps]
    overlaps = [i + 1 for i, ((_, pe), (cs, _)) in enumerate(zip(spans, spans[1:])) if cs < pe]
    outside = [i for i, (s, e) in enumerate(spans) if s < 0 or e > real_duration + END_TOLERANCE_S]
    return [
        _check("start_before_end", not wrong, "início < fim em todos" if not wrong else f"início ≥ fim em {wrong}"),
        _check("chronological", not not_chrono, "ordem cronológica" if not not_chrono
               else f"fora de ordem em {not_chrono}"),
        _check("no_overlap", not overlaps, "sem sobreposição" if not overlaps else f"sobreposição em {overlaps}"),
        _check("within_duration", not outside, f"todos entre 0 e {real_duration:.2f} s" if not outside
               else f"fora da duração real ({real_duration:.2f} s) em {outside}"),
    ]


def failure_code(checks: list[dict]) -> str:
    failed = {c["rule"] for c in checks if not c["passed"] and c["severity"] == "blocking"}
    if "json_valid" in failed or "required_fields" in failed or "has_segments" in failed:
        return "INVALID_JSON"
    if "not_truncated" in failed:
        return "TRUNCATED"
    if failed & TIME_RULES:
        return "TIMESTAMPS_INCONSISTENT"
    return "VALIDATION_FAILED"


# ---------------------------------------------------------------- documento

def _segment(start: float, end: float, text: str) -> dict:
    return {"start": round(float(start), 1), "end": round(float(end), 1), "text": normalize_text(text)}


def to_document(raw: dict, real_duration: float, model: str | None, generated_at: datetime | None) -> dict:
    """Resposta validada → documento Narration (data-model §3), com horários em segundos."""
    segments = [_segment(parse_timestamp(s["start"]), parse_timestamp(s["end"]), s["text"]) for s in raw["segments"]]
    doc = {
        "version": DOC_VERSION,
        "language": LANGUAGE,
        "duration_seconds": round(float(real_duration), 2),
        "segments": segments,
        "warnings": [],
        "source": "generated",
        "model": model,
        "generated_at": generated_at.isoformat() if generated_at else None,
    }
    doc["warnings"] = compute_warnings(doc)
    return doc


def compute_warnings(doc: dict) -> list[dict]:
    """Avisos não bloqueantes: ritmo, cobertura e repetição (data-model §3)."""
    segments = doc.get("segments") or []
    duration = float(doc.get("duration_seconds") or 0)
    warnings = []
    for i, seg in enumerate(segments):
        span = seg["end"] - seg["start"]
        if span <= 0:
            continue
        wps = len(words(seg["text"])) / span
        target = "meta 2,0–2,5"
        if wps > WARN_WPS_HIGH:
            warnings.append({"code": "SPEECH_RATE_HIGH", "segment_index": i,
                             "detail": f"{wps:.1f} palavras/s ({target}; limite {WARN_WPS_HIGH:.1f})".replace(".", ",")})
        elif wps < WARN_WPS_LOW:
            warnings.append({"code": "SPEECH_RATE_LOW", "segment_index": i,
                             "detail": f"{wps:.1f} palavras/s ({target}; mínimo {WARN_WPS_LOW:.1f})".replace(".", ",")})
    if duration > 0:
        covered = sum(max(0.0, min(s["end"], duration) - max(s["start"], 0.0)) for s in segments)
        coverage = covered / duration
        if coverage < MIN_COVERAGE:
            warnings.append({"code": "LOW_COVERAGE", "segment_index": None,
                             "detail": f"os trechos cobrem {coverage:.0%} do vídeo"})
    seen: dict[str, int] = {}
    for i, seg in enumerate(segments):
        key = _fold(seg["text"])
        if key and key in seen:
            warnings.append({"code": "REPETITION", "segment_index": i,
                             "detail": f"texto igual ao do trecho {seen[key] + 1}"})
        seen.setdefault(key, i)
    return warnings


def assemble_text(doc: dict | None) -> str:
    """Texto corrido derivado dos segmentos (fonte única, FR-041)."""
    return "\n\n".join(seg["text"] for seg in (doc or {}).get("segments") or [] if seg.get("text"))


# ---------------------------------------------------------------- edição

def validate_edit(base_doc: dict, segments: list[dict]) -> list[dict]:
    """Regras de edição (FR-032): mesmo número de trechos, horários consistentes e texto válido."""
    base = base_doc.get("segments") or []
    if len(segments) != len(base):
        return [{"field": "segments",
                 "issue": f"a edição precisa manter {len(base)} trecho(s); recebidos {len(segments)}"}]
    duration = float(base_doc.get("duration_seconds") or 0)
    issues: list[dict] = []
    previous_end: float | None = None
    previous_start: float | None = None
    for i, seg in enumerate(segments):
        start, end = float(seg["start"]), float(seg["end"])
        text = normalize_text(seg.get("text"))
        if start < 0:
            issues.append({"field": f"segments[{i}].start", "issue": "não pode ser negativo"})
        if not start < end:
            issues.append({"field": f"segments[{i}].end", "issue": "precisa ser depois do início"})
        if end > duration + END_TOLERANCE_S:
            issues.append({"field": f"segments[{i}].end",
                           "issue": f"depois do fim do vídeo ({fmt_clock(duration)})"})
        if previous_start is not None and start < previous_start:
            issues.append({"field": f"segments[{i}].start", "issue": "fora da ordem dos trechos"})
        elif previous_end is not None and start < previous_end:
            issues.append({"field": f"segments[{i}].start",
                           "issue": f"sobrepõe o trecho anterior (termina em {fmt_clock(previous_end)})"})
        if not text:
            issues.append({"field": f"segments[{i}].text", "issue": "obrigatório"})
        elif len(text) > SEGMENT_TEXT_MAX:
            issues.append({"field": f"segments[{i}].text", "issue": f"máximo de {SEGMENT_TEXT_MAX} caracteres"})
        elif _HTML_TAG.search(text):
            issues.append({"field": f"segments[{i}].text", "issue": "HTML não é permitido"})
        previous_start, previous_end = start, end
    return issues


def edited_document(base_doc: dict, segments: list[dict]) -> dict:
    """Documento novo a partir da base e dos trechos já validados (source = edited)."""
    doc = {**base_doc, "segments": [_segment(s["start"], s["end"], s["text"]) for s in segments], "source": "edited"}
    doc["warnings"] = compute_warnings(doc)
    return doc
