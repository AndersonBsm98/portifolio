"""Revisão, edição e aprovação da narração segmentada (feature 006, US3 — T042; US4 — T050). Com banco."""

import json
import time

import pytest
from sqlalchemy import text

from tests.conftest import new_project, upload, wait_for
from tests.fakes import fake_document


@pytest.fixture
def ready_project(client, auth, videos):
    project = new_project(client, auth)
    assert upload(client, project["id"], videos["valid"], auth).status_code == 200
    return project


def _state(client, auth, pid):
    return client.get(f"/projects/{pid}/narration", headers=auth).json()


def _wait_status(client, auth, pid, expected):
    return wait_for(lambda: (s := _state(client, auth, pid))["narration_status"] == expected and s)


def _generate(client, auth, pid, overwrite=False):
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": overwrite}, headers=auth).status_code == 202
    return _wait_status(client, auth, pid, "completed")


def _segments(state_doc):
    return [{"start": s["start"], "end": s["end"], "text": s["text"]} for s in state_doc["segments"]]


def _set_doc(clean_db, pid, column, doc):
    with clean_db.begin() as conn:
        conn.execute(text(f"UPDATE public.projects SET {column} = CAST(:d AS JSONB) WHERE id = :id"),
                     {"d": json.dumps(doc), "id": pid})


# --- PUT /narration/draft --------------------------------------------------------------------

def test_save_draft_ok(client, auth, ready_project):
    pid = ready_project["id"]
    state = _generate(client, auth, pid)
    segments = _segments(state["draft"])
    segments[0]["text"] = "Texto revisado pelo proprietário, com ritmo confortável para a fala."
    segments[0]["end"] = 1.0
    response = client.put(f"/projects/{pid}/narration/draft", json={"segments": segments}, headers=auth)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["draft"]["source"] == "edited" and body["draft_updated_at"]
    assert body["draft"]["segments"][0]["text"].startswith("Texto revisado")
    assert any(w["code"] == "SPEECH_RATE_HIGH" and w["segment_index"] == 0 for w in body["draft"]["warnings"])
    assert body["approved"] is None and body["text"] is None  # editar não publica


def test_segment_count_change_is_refused(client, auth, ready_project):
    pid = ready_project["id"]
    segments = _segments(_generate(client, auth, pid)["draft"])
    response = client.put(f"/projects/{pid}/narration/draft", json={"segments": segments[:-1]}, headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "NARRATION_SEGMENT_COUNT"


def test_end_after_video_is_refused(client, auth, ready_project):
    pid = ready_project["id"]
    segments = _segments(_generate(client, auth, pid)["draft"])
    segments[-1]["end"] = 99.0
    response = client.put(f"/projects/{pid}/narration/draft", json={"segments": segments}, headers=auth)
    error = response.json()["error"]
    assert response.status_code == 422 and error["code"] == "VALIDATION_ERROR"
    assert error["details"][0]["field"] == f"segments[{len(segments) - 1}].end"


def test_html_is_refused(client, auth, ready_project):
    pid = ready_project["id"]
    segments = _segments(_generate(client, auth, pid)["draft"])
    segments[1]["text"] = "<script>alert(1)</script>"
    response = client.put(f"/projects/{pid}/narration/draft", json={"segments": segments}, headers=auth)
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "segments[1].text"


def test_edit_uses_approved_when_there_is_no_draft(client, auth, ready_project, clean_db):
    pid = ready_project["id"]
    _set_doc(clean_db, pid, "narration_approved", fake_document(3.0))
    segments = _segments(fake_document(3.0))
    segments[2]["text"] = "Trecho final revisado."
    response = client.put(f"/projects/{pid}/narration/draft", json={"segments": segments}, headers=auth)
    assert response.status_code == 200
    body = response.json()
    assert body["draft"]["segments"][2]["text"] == "Trecho final revisado."
    assert body["approved"]["segments"][2]["text"] != "Trecho final revisado."


def test_edit_without_any_narration(client, auth, ready_project):
    response = client.put(f"/projects/{ready_project['id']}/narration/draft",
                          json={"segments": [{"start": 0, "end": 1, "text": "x"}]}, headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "NARRATION_DRAFT_REQUIRED"


# --- POST /narration/approve -----------------------------------------------------------------

def test_approve_and_public_view(client, auth, ready_project):
    pid = ready_project["id"]
    state = _generate(client, auth, pid)
    approved = client.post(f"/projects/{pid}/narration/approve", headers=auth)
    assert approved.status_code == 200
    body = approved.json()
    assert body["approved"]["segments"] == body["draft"]["segments"] and body["approved_at"]
    assert body["text"] == "\n\n".join(s["text"] for s in state["draft"]["segments"])
    assert client.post(f"/projects/{pid}/publish", headers=auth).status_code == 200
    public = client.get(f"/projects/{pid}").json()["narration"]
    assert public["format"] == "segments" and public["audio_url"] is None
    assert [s["text"] for s in public["segments"]] == [s["text"] for s in state["draft"]["segments"]]


def test_approve_without_draft(client, auth, ready_project):
    response = client.post(f"/projects/{ready_project['id']}/narration/approve", headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "NARRATION_DRAFT_REQUIRED"


def test_approve_during_processing(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    _generate(client, auth, pid)
    narrator.release.clear()
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    response = client.post(f"/projects/{pid}/narration/approve", headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NARRATION_IN_PROGRESS"
    narrator.release.set()
    _wait_status(client, auth, pid, "completed")


def test_edit_during_generation_discards_late_result(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    segments = _segments(_generate(client, auth, pid)["draft"])
    narrator.release.clear()
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    wait_for(lambda: narrator.calls >= 2)
    time.sleep(0.2)
    segments[0]["text"] = "Edição feita durante a geração."
    assert client.put(f"/projects/{pid}/narration/draft", json={"segments": segments}, headers=auth).status_code == 200
    narrator.release.set()
    state = _wait_status(client, auth, pid, "completed")
    assert state["draft"]["segments"][0]["text"] == "Edição feita durante a geração."
    assert state["draft"]["source"] == "edited"


def test_new_generation_does_not_change_public(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    _generate(client, auth, pid)
    client.post(f"/projects/{pid}/narration/approve", headers=auth)
    assert client.post(f"/projects/{pid}/publish", headers=auth).status_code == 200
    before = client.get(f"/projects/{pid}").json()["narration"]
    _generate(client, auth, pid, overwrite=True)
    assert client.get(f"/projects/{pid}").json()["narration"] == before


def test_failure_after_approval_keeps_both(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    _generate(client, auth, pid)
    approved = client.post(f"/projects/{pid}/narration/approve", headers=auth).json()
    narrator.mode = "fail:RATE_LIMITED"
    client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth)
    state = _wait_status(client, auth, pid, "failed")
    assert state["approved"] == approved["approved"] and state["draft"] == approved["draft"]


def test_patch_narration_text_with_approved(client, auth, ready_project):
    pid = ready_project["id"]
    assert client.patch(f"/projects/{pid}", json={"narration_text": "antiga"}, headers=auth).status_code == 200
    _generate(client, auth, pid)
    client.post(f"/projects/{pid}/narration/approve", headers=auth)
    response = client.patch(f"/projects/{pid}", json={"narration_text": "outra"}, headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NARRATION_SEGMENTED"


def test_review_routes_require_token(client, ready_project):
    pid = ready_project["id"]
    assert client.put(f"/projects/{pid}/narration/draft", json={"segments": []}).status_code == 401
    assert client.post(f"/projects/{pid}/narration/approve").status_code == 401


# --- leitura pública (US4 — T050) ------------------------------------------------------------

def test_public_segments_hide_internal_fields(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    _generate(client, auth, pid)
    client.post(f"/projects/{pid}/narration/approve", headers=auth)
    client.post(f"/projects/{pid}/publish", headers=auth)
    calls = narrator.calls
    raw = client.get(f"/projects/{pid}").text
    for _ in range(3):
        client.get("/projects")
        client.get(f"/projects/{pid}")
    for forbidden in ('"draft"', '"warnings"', '"model"', '"metrics"', "input_tokens", "SPEECH_RATE"):
        assert forbidden not in raw, forbidden
    assert narrator.calls == calls  # nenhuma rota pública chama o narrador


def test_public_legacy_markdown(client, auth, ready_project):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nTexto antigo."}, headers=auth)
    client.post(f"/projects/{pid}/publish", headers=auth)
    narration = client.get(f"/projects/{pid}").json()["narration"]
    assert narration["format"] == "markdown" and narration["segments"] is None
    assert narration["text"] == "## Visão geral\nTexto antigo."


def test_draft_project_is_not_public(client, auth, ready_project):
    assert client.get(f"/projects/{ready_project['id']}").status_code == 404
