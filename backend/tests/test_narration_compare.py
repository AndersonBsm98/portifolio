"""Relatórios da comparação da narração (feature 008, T005). Sem rede nem banco."""

import random

import pytest

from app.integrations.ai.base import NarrationResult
from scripts import narration_compare as nc
from tests.fakes import fake_document

DIRECTIONS = {"A": ("", []), "B": ("Foco secreto B.", ["tarifas"]), "C": ("Foco secreto C.", ["inexistente"])}


def _ok(marker):
    doc = fake_document()
    doc["segments"][0]["text"] = f"Texto da condição {marker}."
    return {"ok": True, "stages": [], "result": NarrationResult(doc, "gemini-3.5-flash-lite", 10, 5, 1000, True)}


def _outcomes():
    return {c: _ok(f"marca{c}") for c in nc.CONDITIONS}


@pytest.mark.parametrize("seed", range(6))
def test_mapping_matches_report_and_key(seed):
    mapping = nc.shuffle_conditions(random.Random(seed))
    assert sorted(mapping.values()) == ["A", "B", "C"]
    outcomes = _outcomes()
    report = nc.blind_report("antes", "cabeçalho", mapping, outcomes)
    key = nc.answer_key("antes", mapping, outcomes, DIRECTIONS)
    positions = [report.index(f"marca{mapping[b]}") for b in nc.BLIND]
    assert positions == sorted(positions)
    for blind, condition in mapping.items():
        assert f"| {blind} | {condition} |" in key


def test_report_does_not_reveal_condition():
    report = nc.blind_report("antes", "cabeçalho", {"X": "C", "Y": "A", "Z": "B"}, _outcomes())
    assert "Foco secreto" not in report and "sem direcionamento" not in report
    assert "## Teste X" in report and "## Teste A" not in report


def test_key_lists_directions_and_items():
    key = nc.answer_key("antes", {"X": "A", "Y": "B", "Z": "C"}, _outcomes(), DIRECTIONS)
    assert "Foco secreto B." in key and "tarifas: presente" in key and "inexistente: ausente" in key


def test_failed_condition_exit_code():
    outcomes = _outcomes()
    assert nc.exit_code(outcomes) == 0
    outcomes["B"] = {"ok": False, "code": "RATE_LIMITED", "stages": ["uploading"]}
    assert nc.exit_code(outcomes) == 1
    assert "RATE_LIMITED" in nc.blind_report("antes", "", {"X": "A", "Y": "B", "Z": "C"}, outcomes)


def test_refuses_to_overwrite(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(nc, "VALIDATION_DIR", tmp_path)
    (tmp_path / "antes.md").write_text("original", encoding="utf-8")
    code = nc.main(["--project", "0e07309e-7a90-4c16-9d2a-59151ce67ae1", "--direction-b", "b", "--direction-c", "c",
                    "--label", "antes"])
    assert code == 2 and "já existe" in capsys.readouterr().err
    assert (tmp_path / "antes.md").read_text(encoding="utf-8") == "original"
