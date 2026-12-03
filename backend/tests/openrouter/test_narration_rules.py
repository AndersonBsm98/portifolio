"""Unit tests das regras de narração (research R8–R9) — sem rede."""

import json

import pytest

from tests.openrouter.narration import (build_messages, enrich_segments, extract_json, fmt_mmss, parse_timestamp,
                                        validate)

DURATION = 41.57
PT = "A aplicação apresenta uma tela de indicadores com os dados do período"


def narration(segments, language="pt-BR", duration=41.5):
    return {"duration_seconds": duration, "language": language, "segments": segments}


def seg(start, end, text=PT):
    return {"start": start, "end": end, "text": text}


def good():
    return narration([seg("00:00", "00:05"), seg("00:05", "00:10"), seg("00:10", "00:16"), seg("00:16", "00:22"),
                      seg("00:22", "00:28"), seg("00:28", "00:34"), seg("00:34", "00:41")])


def rule(result, name):
    return [c for c in result["checks"] if c["rule"] == name]


def test_parse_timestamp():
    assert parse_timestamp("00:05") == 5
    assert parse_timestamp("1:02:03") == 3723
    assert parse_timestamp(7.5) == 7.5
    with pytest.raises(ValueError):
        parse_timestamp("abc")
    assert fmt_mmss(65.4) == "01:05"


@pytest.mark.parametrize("content,mode", [
    ('{"a": 1}', "direct"),
    ('Segue:\n```json\n{"a": 1}\n```', "fenced_block"),
    ('Resposta: {"a": 1} fim', "brace_slice"),
    ("sem json aqui", "failed"),
])
def test_extract_json(content, mode):
    value, got = extract_json(content)
    assert got == mode
    assert (value == {"a": 1}) if mode != "failed" else value is None


def test_good_narration_passes():
    result = validate(good(), DURATION)
    assert result["status"] == "passed", [c for c in result["checks"] if not c["passed"]]


def test_invalid_json_fails():
    result = validate(None, DURATION, json_ok=False)
    assert result["status"] == "failed" and rule(result, "json_valid")[0]["passed"] is False
    assert validate(None, DURATION)["status"] == "not_run"


def test_required_fields_and_segments():
    assert validate({"language": "pt-BR", "segments": []}, DURATION)["status"] == "failed"
    result = validate(narration([{"start": "00:00", "text": PT}]), DURATION)
    assert rule(result, "required_fields")[0]["passed"] is False
    result = validate(narration([]), DURATION)
    assert rule(result, "has_segments")[0]["passed"] is False


def test_timestamp_format():
    result = validate(narration([seg("zero", "00:05")]), DURATION)
    assert rule(result, "timestamp_format")[0]["passed"] is False


def test_start_before_end():
    result = validate(narration([seg("00:05", "00:05")]), DURATION)
    assert rule(result, "start_before_end")[0]["passed"] is False


def test_chronological_and_overlap():
    result = validate(narration([seg("00:10", "00:15"), seg("00:00", "00:05")]), DURATION)
    assert rule(result, "chronological")[0]["passed"] is False
    result = validate(narration([seg("00:00", "00:06"), seg("00:05", "00:10")]), DURATION)
    assert rule(result, "no_overlap")[0]["passed"] is False
    result = validate(narration([seg("00:00", "00:05"), seg("00:05", "00:10")]), DURATION)  # encostar é permitido
    assert rule(result, "no_overlap")[0]["passed"] is True


def test_within_duration_with_tolerance():
    ok = validate(narration([seg("00:36", "00:42")]), DURATION)  # 42 <= 41.57 + 1
    assert rule(ok, "within_duration")[0]["passed"] is True
    bad = validate(narration([seg("00:36", "00:43")]), DURATION)
    assert rule(bad, "within_duration")[0]["passed"] is False


def test_declared_duration_is_warning():
    data = good()
    data["duration_seconds"] = 30
    result = validate(data, DURATION)
    check = rule(result, "declared_duration")[0]
    assert check["passed"] is False and check["severity"] == "warning"
    assert result["status"] == "passed"


def test_text_non_empty():
    result = validate(narration([seg("00:00", "00:05", "Tela inicial")]), DURATION)
    assert rule(result, "text_non_empty")[0]["passed"] is False


def test_language_pt_br():
    english = "The application shows the main dashboard with the data of the user and the filters"
    result = validate(narration([seg("00:00", "00:06", english)]), DURATION)
    assert rule(result, "language_pt_br")[0]["passed"] is False
    result = validate(narration([seg("00:00", "00:05")], language="en"), DURATION)
    assert rule(result, "language_pt_br")[0]["passed"] is False


def test_speech_rate():
    long_text = " ".join(["palavra"] * 20) + " de que a"
    result = validate(narration([seg("00:00", "00:05", long_text)]), DURATION)
    assert rule(result, "speech_rate")[0]["passed"] is False
    result = validate(narration([seg("00:00", "00:20", "A tela de dados")]), DURATION)  # 0,2/s → só aviso
    slow = [c for c in rule(result, "speech_rate") if c["severity"] == "warning"]
    assert slow and slow[0]["passed"] is False
    assert all(c["passed"] for c in rule(result, "speech_rate") if c["severity"] == "blocking")


def test_coverage_is_warning_and_status_passed_with_only_warnings():
    result = validate(narration([seg("00:00", "00:05")]), DURATION)
    check = rule(result, "coverage")[0]
    assert check["passed"] is False and check["severity"] == "warning"
    assert result["status"] == "passed"


def test_enrich_segments_keeps_text():
    enriched = enrich_segments(narration([seg("00:00", "00:04", "um dois tres quatro cinco seis sete oito")]))
    assert enriched[0]["text"] == "um dois tres quatro cinco seis sete oito"
    assert enriched[0]["word_count"] == 8 and enriched[0]["words_per_second"] == 2.0


def test_build_messages_has_no_project_context():
    messages = build_messages("PROMPT", [{"type": "video_url", "video_url": {"url": "data:x"}}], DURATION, False)
    assert len(messages) == 1 and messages[0]["role"] == "user"
    parts = messages[0]["content"]
    assert parts[0] == {"type": "text", "text": "PROMPT"}
    assert parts[1]["type"] == "video_url"
    assert "41.57" in parts[2]["text"] and "00:41" in parts[2]["text"]
    assert "frames" not in parts[2]["text"]
    frames = build_messages("P", [], DURATION, True)[0]["content"][-1]["text"]
    assert "Os frames são amostras do vídeo" in frames
    assert json.dumps(messages, ensure_ascii=False).count("text") >= 2
