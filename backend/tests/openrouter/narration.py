"""Montagem do pedido de narração, extração do JSON e validação automática (research R8–R9). Funções puras."""

import json
import re
from typing import Literal

END_TOLERANCE_S = 1.0
DECLARED_DURATION_TOLERANCE_S = 2.0
MIN_WORDS = 3
MAX_WPS = 3.5
MIN_WPS_WARN = 1.0
MIN_COVERAGE = 0.70
PT_LANG_CODES = {"pt-br", "pt_br", "pt"}
PT_WORDS = {"de", "que", "o", "a", "os", "as", "e", "do", "da", "dos", "das", "para", "com", "uma", "um", "em",
            "no", "na", "nos", "nas", "é", "são", "ao", "à", "pela", "pelo", "como", "mais", "seu", "sua", "também",
            "não", "por", "se", "este", "esta", "essa", "esse", "onde", "quando", "aplicação", "tela", "dados"}
EN_WORDS = {"the", "and", "of", "to", "is", "in", "on", "with", "for", "this", "that", "are", "a", "an", "it",
            "screen", "data", "user", "shows", "which", "from", "by", "as", "be", "can", "will"}
_TS = re.compile(r"^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2}(?:\.\d+)?)\s*$")
_WORD = re.compile(r"[A-Za-zÀ-ÿ0-9]+(?:[-'][A-Za-zÀ-ÿ0-9]+)*")


# ---------------------------------------------------------------- timestamps

def parse_timestamp(value) -> float:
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


def words(text: str) -> list[str]:
    return _WORD.findall(text or "")


# ------------------------------------------------------------------- pedido

def format_instruction(real_duration: float, frames: bool) -> str:
    lines = [
        "Instruções de formato (obrigatórias):",
        f"- Duração real do vídeo: {real_duration:.2f} segundos.",
        f"- Use timestamps no formato MM:SS entre 00:00 e {fmt_mmss(real_duration)}; segmentos em ordem "
        "cronológica, sem sobreposição, cada um com início menor que o fim.",
        "- Cada texto deve caber no tempo do segmento: cerca de 2 a 3 palavras por segundo.",
        "- Escreva em português do Brasil.",
        '- Responda somente com este JSON: {"duration_seconds": <número>, "language": "pt-BR", '
        '"segments": [{"start": "MM:SS", "end": "MM:SS", "text": "..."}]}',
    ]
    if frames:
        lines.append("- Os frames são amostras do vídeo; use os timestamps indicados como referência temporal.")
    return "\n".join(lines)


def build_messages(prompt: str, visual_parts: list[dict], real_duration: float, frames: bool) -> list[dict]:
    """Uma única mensagem: prompt configurável + conteúdo visual + instrução de formato. Sem contexto do projeto."""
    content = [{"type": "text", "text": prompt.strip()}, *visual_parts,
               {"type": "text", "text": format_instruction(real_duration, frames)}]
    return [{"role": "user", "content": content}]


# --------------------------------------------------------------------- JSON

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


# ---------------------------------------------------------------- validação

def _check(rule, passed, message, severity="blocking", segment_index=None) -> dict:
    item = {"rule": rule, "severity": severity, "passed": bool(passed), "message": message}
    if segment_index is not None:
        item["segment_index"] = segment_index
    return item


def _is_pt_br(text: str) -> bool:
    tokens = [w.lower() for w in words(text)]
    pt = sum(t in PT_WORDS for t in tokens)
    en = sum(t in EN_WORDS and t not in PT_WORDS for t in tokens)
    return pt > en and pt > 0


def validate(narration: dict | None, real_duration: float, json_ok: bool | None = None) -> dict:
    """Aplica as regras de research R9. Devolve {"status", "checks"}."""
    if narration is None and json_ok is None:
        return {"status": "not_run", "checks": []}
    checks = [_check("json_valid", narration is not None,
                     "JSON extraído da resposta" if narration is not None else "a resposta não contém JSON válido")]
    if narration is None:
        return {"status": "failed", "checks": checks}

    segments = narration.get("segments")
    missing = [k for k, t in (("duration_seconds", (int, float)), ("language", str), ("segments", list))
               if not isinstance(narration.get(k), t) or isinstance(narration.get(k), bool)]
    seg_missing = []
    if isinstance(segments, list):
        for i, seg in enumerate(segments):
            if not isinstance(seg, dict) or any(k not in seg for k in ("start", "end", "text")):
                seg_missing.append(i)
    checks.append(_check("required_fields", not missing and not seg_missing,
                         "campos obrigatórios presentes" if not missing and not seg_missing else
                         f"faltando/inválidos: {missing or ''} {('segmentos ' + str(seg_missing)) if seg_missing else ''}".strip()))
    has_segments = isinstance(segments, list) and len(segments) > 0
    checks.append(_check("has_segments", has_segments,
                         f"{len(segments)} segmento(s)" if has_segments else "nenhum segmento"))
    if not has_segments or seg_missing:
        return {"status": "failed", "checks": checks}

    parsed: list[tuple[float, float] | None] = []
    bad_ts = []
    for i, seg in enumerate(segments):
        try:
            parsed.append((parse_timestamp(seg["start"]), parse_timestamp(seg["end"])))
        except ValueError:
            parsed.append(None)
            bad_ts.append(i)
    checks.append(_check("timestamp_format", not bad_ts, "timestamps legíveis" if not bad_ts else
                         f"timestamps ilegíveis nos segmentos {bad_ts}"))

    valid = [(i, p) for i, p in enumerate(parsed) if p is not None]
    wrong_order = [i for i, (s, e) in valid if not s < e]
    checks.append(_check("start_before_end", not wrong_order, "início < fim em todos" if not wrong_order else
                         f"início ≥ fim nos segmentos {wrong_order}"))
    not_chrono, overlaps, gaps = [], [], []
    for (pi, (ps, pe)), (ci, (cs, ce)) in zip(valid, valid[1:]):
        if cs < ps:
            not_chrono.append(ci)
        if cs < pe:
            overlaps.append(ci)
        elif cs > pe:
            gaps.append(ci)
    checks.append(_check("chronological", not not_chrono, "ordem cronológica" if not not_chrono else
                         f"fora de ordem nos segmentos {not_chrono}"))
    checks.append(_check("no_overlap", not overlaps, "sem sobreposição" + (f" (lacunas antes dos segmentos {gaps})"
                                                                            if gaps else "")
                         if not overlaps else f"sobreposição nos segmentos {overlaps}"))
    outside = [i for i, (s, e) in valid if s < 0 or e > real_duration + END_TOLERANCE_S]
    checks.append(_check("within_duration", not outside,
                         f"todos entre 0 e {real_duration:.2f} s (+{END_TOLERANCE_S:g} s)" if not outside else
                         f"fora da duração real ({real_duration:.2f} s) nos segmentos {outside}"))

    declared = narration.get("duration_seconds")
    if isinstance(declared, (int, float)) and not isinstance(declared, bool):
        diff = abs(declared - real_duration)
        checks.append(_check("declared_duration", diff <= DECLARED_DURATION_TOLERANCE_S,
                             f"declarada {declared} s vs real {real_duration:.2f} s (diferença {diff:.2f} s)",
                             severity="warning"))

    short = [i for i, seg in enumerate(segments) if len(words(str(seg.get("text") or ""))) < MIN_WORDS]
    checks.append(_check("text_non_empty", not short, "todos os textos têm conteúdo" if not short else
                         f"texto vazio ou com menos de {MIN_WORDS} palavras nos segmentos {short}"))

    language = str(narration.get("language") or "").strip().lower()
    all_text = " ".join(str(seg.get("text") or "") for seg in segments)
    lang_ok = language in PT_LANG_CODES and _is_pt_br(all_text)
    checks.append(_check("language_pt_br", lang_ok,
                         f"idioma declarado '{narration.get('language')}' e texto em português" if lang_ok else
                         f"idioma declarado '{narration.get('language')}' ou texto não parece pt-BR"))

    fast, slow = [], []
    for i, p in valid:
        duration = p[1] - p[0]
        if duration <= 0:
            continue
        wps = len(words(str(segments[i].get("text") or ""))) / duration
        if wps > MAX_WPS:
            fast.append(f"{i} ({wps:.1f}/s)")
        elif wps < MIN_WPS_WARN:
            slow.append(f"{i} ({wps:.1f}/s)")
    checks.append(_check("speech_rate", not fast, f"≤ {MAX_WPS:g} palavras/s em todos" if not fast else
                         f"texto longo demais para o tempo nos segmentos {', '.join(fast)}"))
    if slow:
        checks.append(_check("speech_rate", False, f"texto curto (< {MIN_WPS_WARN:g} palavra/s) nos segmentos "
                             f"{', '.join(slow)}", severity="warning"))

    covered = sum(max(0.0, min(e, real_duration) - max(s, 0.0)) for _, (s, e) in valid)
    coverage = covered / real_duration if real_duration > 0 else 0
    checks.append(_check("coverage", coverage >= MIN_COVERAGE, f"segmentos cobrem {coverage:.0%} do vídeo",
                         severity="warning"))

    failed = any(not c["passed"] and c["severity"] == "blocking" for c in checks)
    return {"status": "failed" if failed else "passed", "checks": checks}


def enrich_segments(narration: dict | None) -> list[dict]:
    enriched = []
    for i, seg in enumerate((narration or {}).get("segments") or []):
        if not isinstance(seg, dict):
            continue
        item = {"index": i, "start": seg.get("start"), "end": seg.get("end"), "start_seconds": None,
                "end_seconds": None, "text": seg.get("text"), "word_count": len(words(str(seg.get("text") or ""))),
                "words_per_second": None}
        try:
            item["start_seconds"] = parse_timestamp(seg.get("start"))
            item["end_seconds"] = parse_timestamp(seg.get("end"))
            span = item["end_seconds"] - item["start_seconds"]
            if span > 0:
                item["words_per_second"] = round(item["word_count"] / span, 2)
        except ValueError:
            pass
        enriched.append(item)
    return enriched
