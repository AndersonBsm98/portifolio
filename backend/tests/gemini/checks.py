"""Validação da narração da POC 005 (research R7).

Reaproveita as regras da POC 004 (tests.openrouter.narration, só importação) e acrescenta:
not_truncated, no_excess_repetition e speech_rate_target.
"""

from __future__ import annotations

import re
import unicodedata

from tests.openrouter.narration import (enrich_segments, extract_json, fmt_mmss, parse_timestamp,  # noqa: F401
                                        validate, words)

MIN_DISTINCT_RATIO = 0.45
MAX_TRIGRAM_SEGMENTS = 2
TARGET_WPS_MIN = 1.6
TARGET_WPS_MAX = 3.0

NARRATION_SCHEMA = {
    "type": "object",
    "required": ["duration_seconds", "language", "segments"],
    "properties": {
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


def _check(rule, passed, message, severity="blocking") -> dict:
    return {"rule": rule, "passed": bool(passed), "severity": severity, "message": message, "segment_index": None}


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", str(text or "").lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def check_not_truncated(finish_reason: str | None) -> dict:
    if finish_reason in (None, ""):
        return _check("not_truncated", True, "finish_reason indisponível", severity="warning")
    ok = finish_reason == "STOP"
    return _check("not_truncated", ok, f"finish_reason={finish_reason}" +
                  ("" if ok else " (resposta cortada pelo limite de saída)" if finish_reason == "MAX_TOKENS" else ""))


def check_repetition(narration: dict) -> list[dict]:
    segments = [s for s in (narration or {}).get("segments") or [] if isinstance(s, dict)]
    texts = [_normalize(s.get("text")) for s in segments]
    seen, dup = {}, []
    for i, t in enumerate(texts):
        if t and t in seen:
            dup.append(f"{seen[t]}={i}")
        seen.setdefault(t, i)
    checks = [_check("no_excess_repetition", not dup, "nenhum segmento repetido" if not dup else
                     f"segmentos com texto idêntico: {', '.join(dup)}")]

    trigram_segments: dict[tuple, set] = {}
    for i, t in enumerate(texts):
        long_words = [w for w in t.split() if len(w) >= 4]
        for tri in zip(long_words, long_words[1:], long_words[2:]):
            trigram_segments.setdefault(tri, set()).add(i)
    repeated = [" ".join(tri) for tri, segs in trigram_segments.items() if len(segs) > MAX_TRIGRAM_SEGMENTS]
    if repeated:
        checks.append(_check("no_excess_repetition", False,
                             f"expressões repetidas em mais de {MAX_TRIGRAM_SEGMENTS} segmentos: {repeated[:5]}",
                             severity="warning"))

    all_words = [w.lower() for s in segments for w in words(str(s.get("text") or ""))]
    if all_words:
        ratio = len(set(all_words)) / len(all_words)
        if ratio < MIN_DISTINCT_RATIO:
            checks.append(_check("no_excess_repetition", False,
                                 f"vocabulário pouco variado ({ratio:.0%} de palavras distintas)", severity="warning"))
    return checks


def check_speech_rate_target(narration: dict) -> dict:
    out = []
    for i, seg in enumerate((narration or {}).get("segments") or []):
        if not isinstance(seg, dict):
            continue
        try:
            span = parse_timestamp(seg.get("end")) - parse_timestamp(seg.get("start"))
        except (ValueError, TypeError):
            continue
        if span <= 0:
            continue
        wps = len(words(str(seg.get("text") or ""))) / span
        if not TARGET_WPS_MIN <= wps <= TARGET_WPS_MAX:
            out.append(f"{i} ({wps:.1f}/s)")
    return _check("speech_rate_target", not out,
                  f"todos entre {TARGET_WPS_MIN:g} e {TARGET_WPS_MAX:g} palavras/s (120–150 palavras/min ≈ 2–2,5/s)"
                  if not out else f"fora da faixa {TARGET_WPS_MIN:g}–{TARGET_WPS_MAX:g} palavras/s: {', '.join(out)}",
                  severity="warning")


def validate_all(narration: dict | None, real_duration: float, finish_reason: str | None,
                 json_ok: bool | None = None) -> dict:
    result = validate(narration, real_duration, json_ok)
    checks = list(result["checks"])
    if result["status"] != "not_run":
        checks.append(check_not_truncated(finish_reason))
    if narration is not None and isinstance(narration.get("segments"), list) and narration["segments"]:
        checks += check_repetition(narration)
        checks.append(check_speech_rate_target(narration))
    if result["status"] == "not_run":
        return {"status": "not_run", "checks": checks}
    failed = any(not c["passed"] and c["severity"] == "blocking" for c in checks)
    return {"status": "failed" if failed else "passed", "checks": checks}


def format_instruction(real_duration: float) -> str:
    return "\n".join([
        "Instruções de formato (obrigatórias):",
        f"- Duração real do vídeo: {real_duration:.2f} segundos.",
        f"- Use timestamps no formato MM:SS entre 00:00 e {fmt_mmss(real_duration)}; segmentos em ordem "
        "cronológica, sem sobreposição, cada um com início menor que o fim.",
        "- Velocidade de referência: 120 a 150 palavras por minuto (cerca de 2 a 2,5 palavras por segundo do "
        "segmento).",
        "- Escreva em português do Brasil (language = \"pt-BR\").",
        '- Responda somente com este JSON: {"duration_seconds": <número>, "language": "pt-BR", '
        '"segments": [{"start": "MM:SS", "end": "MM:SS", "text": "..."}]}',
    ])
