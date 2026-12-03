"""Regras da narração segmentada (data-model §3). Sem banco e sem rede."""

import json
from pathlib import Path

import pytest

from app.integrations.ai import narration as n

POC_NARRATION = Path(__file__).parent / "gemini" / "results" / "narracao.json"

REAL = 41.57
RAW_OK = {
    "duration_seconds": 41.57,
    "language": "pt-BR",
    "segments": [
        {"start": "00:00", "end": "00:08", "text": "A aplicação centraliza o controle de entrada e saída dos veículos."},
        {"start": "00:08", "end": "00:20", "text": "O painel mostra a ocupação das vagas e o histórico de cada placa."},
        {"start": "00:20", "end": "00:41", "text": "As tarifas são calculadas automaticamente a partir do tempo de permanência."},
    ],
}


def _raw(**changes):
    raw = json.loads(json.dumps(RAW_OK))
    for key, value in changes.items():
        raw[key] = value
    return raw


def _segments(*spans):
    return [{"start": s, "end": e, "text": t} for s, e, t in spans]


def _failed_rules(checks):
    return {c["rule"] for c in checks if not c["passed"] and c["severity"] == "blocking"}


def test_valid_response_passes():
    status, checks = n.validate_all(RAW_OK, REAL, "STOP")
    assert status == "passed", checks


def test_poc_response_passes_when_available():
    if not POC_NARRATION.exists():
        pytest.skip("resultado da POC 005 ausente")
    raw = json.loads(POC_NARRATION.read_text(encoding="utf-8"))["narration"]
    status, checks = n.validate_all(raw, REAL, "STOP")
    assert status == "passed", checks
    doc = n.to_document(raw, REAL, "gemini-3.5-flash-lite", None)
    assert any(w["code"] == "SPEECH_RATE_HIGH" and w["segment_index"] == 0 for w in doc["warnings"])


@pytest.mark.parametrize("raw, finish, rule, code", [
    (None, "STOP", "json_valid", "INVALID_JSON"),
    ({"language": "pt-BR", "segments": []}, "STOP", "required_fields", "INVALID_JSON"),
    (_raw(segments=[]), "STOP", "has_segments", "INVALID_JSON"),
    (_raw(segments=[{"start": "00:05", "end": "00:05", "text": "Texto do trecho em português."}]), "STOP",
     "start_before_end", "TIMESTAMPS_INCONSISTENT"),
    (_raw(segments=[{"start": "00:10", "end": "00:20", "text": "Um trecho da aplicação."},
                    {"start": "00:02", "end": "00:08", "text": "Outro trecho da aplicação."}]), "STOP",
     "chronological", "TIMESTAMPS_INCONSISTENT"),
    (_raw(segments=[{"start": "00:00", "end": "00:10", "text": "Um trecho da aplicação."},
                    {"start": "00:08", "end": "00:20", "text": "Outro trecho da aplicação."}]), "STOP",
     "no_overlap", "TIMESTAMPS_INCONSISTENT"),
    (_raw(segments=[{"start": "00:00", "end": "00:50", "text": "Um trecho longo da aplicação."}]), "STOP",
     "within_duration", "TIMESTAMPS_INCONSISTENT"),
    (_raw(segments=[{"start": "00:00", "end": "00:10", "text": "   "}]), "STOP", "text_non_empty",
     "VALIDATION_FAILED"),
    (_raw(language="en", segments=[{"start": "00:00", "end": "00:10",
                                    "text": "The application shows the data for this user and the screen."}]),
     "STOP", "language_pt_br", "VALIDATION_FAILED"),
    (RAW_OK, "MAX_TOKENS", "not_truncated", "TRUNCATED"),
])
def test_blocking_rules(raw, finish, rule, code):
    status, checks = n.validate_all(raw, REAL, finish)
    assert status == "failed"
    assert rule in _failed_rules(checks)
    assert n.failure_code(checks) == code


def test_fast_segment_is_only_a_warning():
    raw = _raw(segments=[{"start": "00:00", "end": "00:02",
                          "text": "Tela de login do aplicativo Midas Park Estacionamento."},
                         {"start": "00:02", "end": "00:40",
                          "text": "O painel organiza as operações do estacionamento e calcula as tarifas."}])
    status, _ = n.validate_all(raw, REAL, "STOP")
    assert status == "passed"
    doc = n.to_document(raw, REAL, "m", None)
    high = [w for w in doc["warnings"] if w["code"] == "SPEECH_RATE_HIGH"]
    assert high and high[0]["segment_index"] == 0 and "4,0" in high[0]["detail"]


def test_document_uses_seconds_and_real_duration():
    doc = n.to_document(_raw(duration_seconds=30), REAL, "gemini-3.5-flash-lite", None)
    assert doc["duration_seconds"] == 41.57
    assert doc["segments"][1] == {"start": 8.0, "end": 20.0, "text": RAW_OK["segments"][1]["text"]}
    assert doc["source"] == "generated" and doc["version"] == 1 and doc["language"] == "pt-BR"


def test_warnings_low_coverage_and_repetition():
    doc = {"duration_seconds": 100.0, "segments": _segments(
        (0, 10, "A aplicação registra a entrada dos veículos no pátio."),
        (10, 20, "A aplicação registra a entrada dos veículos no pátio."))}
    codes = {w["code"] for w in n.compute_warnings(doc)}
    assert {"LOW_COVERAGE", "REPETITION"} <= codes


def test_assemble_text():
    doc = n.to_document(RAW_OK, REAL, "m", None)
    assert n.assemble_text(doc) == "\n\n".join(s["text"] for s in RAW_OK["segments"])
    assert n.assemble_text(None) == ""


def test_validate_edit_ok_and_edited_document():
    base = n.to_document(RAW_OK, REAL, "m", None)
    edit = _segments((0, 7.5, "Texto revisado do primeiro trecho."), (8, 20, "Segundo."), (20, 41.5, "Terceiro."))
    assert n.validate_edit(base, edit) == []
    doc = n.edited_document(base, edit)
    assert doc["source"] == "edited" and doc["segments"][0]["end"] == 7.5


def test_validate_edit_segment_count():
    base = n.to_document(RAW_OK, REAL, "m", None)
    issues = n.validate_edit(base, _segments((0, 10, "Só um trecho.")))
    assert issues[0]["field"] == "segments"


@pytest.mark.parametrize("spans, field", [
    (((0, 8, "a"), (8, 20, "b"), (20, 45, "c")), "segments[2].end"),
    (((0, 8, "a"), (8, 8, "b"), (20, 41, "c")), "segments[1].end"),
    (((0, 10, "a"), (8, 20, "b"), (20, 41, "c")), "segments[1].start"),
    (((0, 8, "a"), (8, 20, " "), (20, 41, "c")), "segments[1].text"),
    (((0, 8, "a"), (8, 20, "<b>x</b>"), (20, 41, "c")), "segments[1].text"),
    (((0, 8, "a"), (8, 20, "x" * 601), (20, 41, "c")), "segments[1].text"),
])
def test_validate_edit_issues(spans, field):
    base = n.to_document(RAW_OK, REAL, "m", None)
    issues = n.validate_edit(base, _segments(*spans))
    assert field in {i["field"] for i in issues}, issues


def test_extract_json_variants():
    assert n.extract_json('{"a": 1}')[1] == "direct"
    assert n.extract_json('```json\n{"a": 1}\n```')[1] == "fenced_block"
    assert n.extract_json('texto {"a": 1} fim')[1] == "brace_slice"
    assert n.extract_json("nada") == (None, "failed")


def test_fmt_clock():
    assert n.fmt_clock(41.57) == "00:41.6"
    assert n.fmt_clock(75) == "01:15.0"


# ---------------------------------------------------------------- cenas (feature 008)

def test_schema_asks_scenes_first():
    assert next(iter(n.NARRATION_SCHEMA["properties"])) == "scenes"
    assert "scenes" in n.NARRATION_SCHEMA["required"]


@pytest.mark.parametrize("scenes", [
    [{"start": "00:00", "end": "00:08", "shows": "Painel de ocupação"}], [], None, "texto", [{"start": "xx"}],
])
def test_scenes_never_block_and_are_discarded(scenes):
    raw = _raw(scenes=scenes)
    status, checks = n.validate_all(raw, REAL, "STOP")
    assert status == "passed", checks
    assert "scenes" not in n.to_document(raw, REAL, "gemini-3.5-flash-lite", None)
