"""Unit tests das regras novas da POC 005 (sem rede)."""

from tests.gemini.checks import (NARRATION_SCHEMA, check_not_truncated, check_repetition, check_speech_rate_target,
                                 format_instruction, validate_all)


def narration(*texts, span=10):
    segs = []
    for i, text in enumerate(texts):
        segs.append({"start": f"00:{i * span:02d}", "end": f"00:{(i + 1) * span:02d}", "text": text})
    return {"duration_seconds": span * len(texts), "language": "pt-BR", "segments": segs}


def words_n(n, prefix="palavra"):
    return " ".join(f"{prefix}{i}" for i in range(n))


def test_not_truncated():
    assert check_not_truncated("STOP")["passed"]
    bad = check_not_truncated("MAX_TOKENS")
    assert not bad["passed"] and bad["severity"] == "blocking"


def test_duplicate_segment_is_blocking():
    checks = check_repetition(narration("A tela mostra o painel.", "a tela mostra o painel!"))
    assert checks[0]["rule"] == "no_excess_repetition" and not checks[0]["passed"]
    assert checks[0]["severity"] == "blocking"


def test_trigram_in_three_segments_warns():
    t = "painel exibe indicadores"
    checks = check_repetition(narration(f"O {t} de vendas.", f"Aqui o {t} mensais.", f"Por fim o {t} gerais."))
    warn = [c for c in checks if c["severity"] == "warning"]
    assert warn and not warn[0]["passed"]


def test_low_distinct_ratio_warns():
    checks = check_repetition(narration("dados dados dados dados painel", "painel painel dados dados dados x"))
    assert any(c["severity"] == "warning" and "variado" in c["message"] for c in checks)


def test_speech_rate_target():
    assert check_speech_rate_target(narration(words_n(22)))["passed"]  # 2,2/s
    for n in (12, 32):  # 1,2/s e 3,2/s
        c = check_speech_rate_target(narration(words_n(n)))
        assert not c["passed"] and c["severity"] == "warning"


def test_validate_all_combines():
    text_a = ("Esta aplicação apresenta um painel com indicadores de vendas para a equipe comercial "
              "acompanhar resultados e metas")
    text_b = ("Em seguida o usuário aplica filtros por período e região para comparar o desempenho "
              "das lojas no mapa")
    ok = validate_all(narration(text_a, text_b), 20.0, "STOP", json_ok=True)
    assert ok["status"] == "passed"
    rules = {c["rule"] for c in ok["checks"]}
    assert {"not_truncated", "no_excess_repetition", "speech_rate_target", "within_duration"} <= rules
    assert validate_all(narration(text_a, text_b), 20.0, "MAX_TOKENS", json_ok=True)["status"] == "failed"
    assert validate_all(narration(text_a, text_a), 20.0, "STOP", json_ok=True)["status"] == "failed"
    assert validate_all(None, 20.0, "STOP", json_ok=False)["status"] == "failed"


def test_schema_and_instruction():
    assert NARRATION_SCHEMA["required"] == ["duration_seconds", "language", "segments"]
    assert "oneOf" not in str(NARRATION_SCHEMA)
    text = format_instruction(41.57)
    assert "41.57" in text and "00:41" in text and "120 a 150" in text
