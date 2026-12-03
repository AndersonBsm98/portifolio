"""Unit tests do relatório da POC 005 (sem rede)."""

import json

import pytest

from tests.gemini import report
from tests.gemini import settings as gem_settings
from tests.gemini.report import COST_UNAVAILABLE, SECTION_TITLES, comparison_004, render_report

CONFIG = {"GEMINI_MODEL": "gemini-2.5-flash-lite", "GEMINI_API_KEY": "configurada", "GEMINI_STRUCTURED_OUTPUT": True,
          "GEMINI_TIMEOUT_SECONDS": 300, "GEMINI_MAX_OUTPUT_TOKENS": 8192}
ALLOW = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"]


@pytest.fixture(autouse=True)
def tmp_results(tmp_path, monkeypatch):
    monkeypatch.setattr(gem_settings, "results_dir", lambda: tmp_path)
    return tmp_path


def connection(switched=False):
    return {"ok": True, "free_tier": {"declared_by_owner": True, "detected_by_api": False},
            "model": {"requested": "gemini-2.5-flash-lite",
                      "used": "gemini-3.5-flash-lite" if switched else "gemini-2.5-flash-lite",
                      "switched": switched, "switch_reason": "MODEL_UNAVAILABLE: restrito" if switched else None,
                      "free_video_allowlist": ALLOW},
            "text_test": {"response": "Olá", "model_version": "v1", "elapsed_seconds": 1.2},
            "calls": [{"kind": "generation", "purpose": "text", "attempt": 1, "status_code": 200,
                       "model": "gemini-3.5-flash-lite" if switched else "gemini-2.5-flash-lite",
                       "elapsed_seconds": 1.2, "prompt_tokens": 20, "output_tokens": 50, "total_tokens": 70}],
            "error": None}


HUMAN_DONE = {"criterios": {k: {"nota": n, "comentario": ""} for k, n in zip(
    ("fidelidade_ao_video", "ausencia_de_invencoes", "precisao_dos_timestamps", "qualidade_texto_pt_br"),
    (5, 5, 4, 4))}, "recomendacao": "viavel"}


def test_sections_in_order_and_cost_never_zero():
    text = render_report(connection(), None, None, None, CONFIG)
    positions = [text.index(t) for t in SECTION_TITLES]
    assert positions == sorted(positions) and len(SECTION_TITLES) == 15
    assert COST_UNAVAILABLE in text
    assert "Custo: 0" not in text and "custo: 0" not in text
    assert "declarado pelo proprietário" in text
    assert "o Google pode usar o conteúdo enviado" in text


def test_twenty_criteria_with_pending():
    text = render_report(None, None, None, None, CONFIG)
    section = text.split(SECTION_TITLES[13])[1].split(SECTION_TITLES[14])[0]
    rows = [line for line in section.splitlines() if line.startswith("| ") and line[2].isdigit()]
    assert len(rows) == 20
    assert "A utilização ocorrer dentro do plano gratuito." in section and "⏳" in section


def test_switch_highlighted():
    text = render_report(connection(switched=True), None, None, None, CONFIG)
    assert "Troca automática de modelo" in text and "gemini-3.5-flash-lite" in text


def test_recommendation_pending_then_done():
    assert "Pendente de avaliação humana" in render_report(connection(), None, None, None, CONFIG)
    text = render_report(connection(), None, None, HUMAN_DONE, CONFIG)
    assert "Viável — recomenda-se" in text and "aprovada" in text


def test_comparison_004(tmp_path):
    d = tmp_path / "or"
    d.mkdir()
    assert comparison_004(d) == {"executed": False}
    (d / "connection.json").write_text(json.dumps({"ok": False, "requested_model": "google/gemma:free",
                                                   "error": {"code": "RATE_LIMITED", "detail": "429 upstream"}}),
                                       encoding="utf-8")
    cmp = comparison_004(d)
    assert cmp["executed"] and cmp["error_code"] == "RATE_LIMITED" and cmp["narration"] is False
    text = render_report(connection(), None, None, None, CONFIG, cmp)
    assert "RATE_LIMITED" in text and "POC 004 (OpenRouter" in text
    assert "não executada" in render_report(connection(), None, None, None, CONFIG, {"executed": False})


def test_write_refuses_secret(monkeypatch):
    with pytest.raises(RuntimeError):
        report.write_text("x.md", "contém segredo-xyz", secret="segredo-xyz")


def test_generate_without_api(tmp_results, monkeypatch):
    monkeypatch.setattr(report, "comparison_004", lambda: {"executed": False})
    (tmp_results / "connection.json").write_text(json.dumps(connection()), encoding="utf-8")
    path = report.generate()
    assert path.read_text(encoding="utf-8").startswith("# Relatório — POC 005")
