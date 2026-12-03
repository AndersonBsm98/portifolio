"""Unit tests do relatório e da avaliação humana (FR-016, FR-019) — sem rede."""

import json

import pytest

from tests.openrouter import report, settings as poc_settings
from tests.openrouter.report import (SECTION_TITLES, UNAVAILABLE, ensure_human_template, evaluate_human,
                                     human_template, render_report)

CONFIG = {"OPENROUTER_BASE_URL": "https://openrouter.ai/api/v1", "OPENROUTER_MODEL": "google/gemma-4-26b-a4b-it:free",
          "OPENROUTER_STRATEGY": "auto", "OPENROUTER_MAX_VIDEO_MB": 20, "OPENROUTER_MAX_VIDEO_SECONDS": 120,
          "OPENROUTER_MAX_FRAMES": 20, "OPENROUTER_FRAME_INTERVAL_SECONDS": 2.0,
          "OPENROUTER_FRAME_DIFF_THRESHOLD": 4.0, "OPENROUTER_TIMEOUT_SECONDS": 180, "OPENROUTER_MAX_RETRIES": 1,
          "OPENROUTER_PROMPT_PATH": "prompts/narration.md"}


@pytest.fixture(autouse=True)
def tmp_results(tmp_path, monkeypatch):
    monkeypatch.setattr(poc_settings, "results_dir", lambda: tmp_path)
    return tmp_path


def human(notas, recomendacao=None):
    data = human_template()
    for name, nota in zip(report.CRITERIA, notas):
        data["criterios"][name]["nota"] = nota
    data["recomendacao"] = recomendacao
    return data


def test_evaluate_human_rules():
    approved = evaluate_human(human([4, 5, 4, 4]))
    assert approved["estado"] == "aprovada" and approved["media"] == 4.25
    # média alta mas ausência de invenções (2º critério) != 5 → reprovada
    assert evaluate_human(human([5, 4, 5, 5]))["estado"] == "reprovada"
    assert evaluate_human(human([5, None, 5, 5]))["estado"] == "pendente"
    assert evaluate_human(None)["estado"] == "pendente"
    with pytest.raises(ValueError):
        evaluate_human(human([6, 5, 5, 5]))


def test_report_with_nothing_shows_unavailable_and_all_sections_in_order():
    text = render_report(None, None, None, None, CONFIG)
    positions = [text.index(title) for title in SECTION_TITLES]
    assert positions == sorted(positions)
    assert UNAVAILABLE in text
    assert "Pendente de avaliação humana" in text


def test_report_metrics_none_are_unavailable_and_recommendation_after_evaluation():
    connection = {"ok": True, "key": {"is_free_tier": True}, "model": {"free": True, "input_modalities": ["video"]},
                  "text_test": {"response": "ok"},
                  "calls": [{"kind": "generation", "purpose": "text", "attempt": 1, "http_status": 200,
                             "elapsed_seconds": 1.2, "prompt_tokens": None, "completion_tokens": None,
                             "cost": None, "used_model": "google/gemma-4-26b-a4b-it:free",
                             "requested_model": "google/gemma-4-26b-a4b-it:free", "error": None}]}
    pending = render_report(connection, None, None, None, CONFIG)
    assert "Tokens totais das gerações respondidas (entrada / saída): indisponível / indisponível" in pending
    done = render_report(connection, None, None, human([5, 5, 4, 4], "viavel"), CONFIG)
    final = done[done.index(SECTION_TITLES[11]):]
    assert "Viável" in final and "aprovada" in final


def test_human_template_is_not_overwritten(tmp_results):
    path = ensure_human_template()
    data = json.loads(path.read_text(encoding="utf-8"))
    data["criterios"]["fidelidade_ao_video"]["nota"] = 3
    path.write_text(json.dumps(data), encoding="utf-8")
    ensure_human_template()
    assert json.loads(path.read_text(encoding="utf-8"))["criterios"]["fidelidade_ao_video"]["nota"] == 3


def test_write_refuses_secret(tmp_results):
    with pytest.raises(RuntimeError):
        report.write_json("x.json", {"a": "sk-secret-123"}, secret="sk-secret-123")
    assert not (tmp_results / "x.json").exists()
