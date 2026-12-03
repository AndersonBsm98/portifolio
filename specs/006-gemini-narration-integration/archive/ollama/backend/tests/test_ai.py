import threading
import uuid

import pytest
from sqlalchemy import text

from app.integrations.ai.base import PresenterError, sanitize_output
from app.integrations.ai.prompts import PROMPT_VERSION
from app.integrations.ai.tts import markdown_to_speech_text
from tests.conftest import new_project, upload, wait_for
from tests.fakes import FAKE_MARKDOWN


@pytest.fixture
def ready_project(client, auth, videos):
    project = new_project(client, auth, ai_context="Destacar a modelagem dimensional")
    assert upload(client, project["id"], videos["valid"], auth).status_code == 200
    return project


def _state(client, auth, pid):
    return client.get(f"/projects/{pid}/narration", headers=auth).json()


def _wait_status(client, auth, pid, field, expected):
    return wait_for(lambda: (s := _state(client, auth, pid))[field] == expected and s)


def _login(client, owner):
    token = client.post("/auth/login", json={"username": owner[0], "password": owner[1]}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_generate_narration(client, auth, ready_project, presenter):
    pid = ready_project["id"]
    response = client.post(f"/projects/{pid}/narration", headers=auth)
    assert response.status_code == 202
    assert response.headers["Location"] == f"/projects/{pid}/narration"
    assert response.json() == {"project_id": pid, "job": "narration", "status": "processing",
                               "status_url": f"/projects/{pid}/narration"}
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert state["text"] == FAKE_MARKDOWN.strip()
    assert state["prompt_version"] == PROMPT_VERSION and state["narration_generated_at"]
    context = presenter.contexts[-1]
    assert context.ai_context == "Destacar a modelagem dimensional"
    assert context.title == "Midas Park" and context.technologies == ["Airflow", "Postgres"]
    assert presenter.frames_seen[-1] == 6  # vídeo de 3 s → mínimo de 6 frames


def test_duplicate_request_while_processing(client, auth, ready_project, presenter):
    presenter.release.clear()
    pid = ready_project["id"]
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    second = client.post(f"/projects/{pid}/narration", headers=auth)
    assert second.status_code == 409 and second.json()["error"]["code"] == "NARRATION_IN_PROGRESS"
    presenter.release.set()
    _wait_status(client, auth, pid, "narration_status", "completed")


def test_concurrent_claim_only_one_wins(client, ready_project):
    from app.core import database
    from app.projects import repository

    pid = uuid.UUID(ready_project["id"])
    results, barrier = [], threading.Barrier(2)

    def claim():
        with database.session_factory()() as session:
            barrier.wait()
            results.append(repository.claim_narration(session, pid))
            session.commit()

    threads = [threading.Thread(target=claim) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sum(r is not None for r in results) == 1


def test_existing_text_requires_overwrite(client, auth, ready_project):
    pid = ready_project["id"]
    client.post(f"/projects/{pid}/narration", headers=auth)
    _wait_status(client, auth, pid, "narration_status", "completed")
    again = client.post(f"/projects/{pid}/narration", headers=auth)
    assert again.status_code == 409 and again.json()["error"]["code"] == "NARRATION_EXISTS"
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    _wait_status(client, auth, pid, "narration_status", "completed")


def test_video_required(client, auth):
    project = new_project(client, auth)
    response = client.post(f"/projects/{project['id']}/narration", headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "VIDEO_REQUIRED"


def test_published_project_blocked(client, auth, ready_project):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    assert client.post(f"/projects/{pid}/publish", headers=auth).status_code == 200
    response = client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "PROJECT_PUBLISHED"


@pytest.mark.parametrize("mode,code", [("fail", "AI_UNAVAILABLE"), ("invalid", "INVALID_OUTPUT")])
def test_failure_keeps_previous_text(client, auth, ready_project, presenter, mode, code):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "texto anterior"}, headers=auth)
    presenter.mode = mode
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "failed")
    assert state["narration_error"] == code and state["text"] == "texto anterior"


def test_ai_unavailable_reverts_claim(client, auth, ready_project, presenter):
    presenter.mode = "unavailable"
    pid = ready_project["id"]
    response = client.post(f"/projects/{pid}/narration", headers=auth)
    assert response.status_code == 503 and response.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert _state(client, auth, pid)["narration_status"] == "pending"


def test_timeout_discards_late_result_and_allows_retry(app_factory, owner, videos, presenter):
    client = app_factory(AI_JOB_TIMEOUT_SECONDS=1)
    auth = _login(client, owner)
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    pid = project["id"]
    presenter.release.clear()
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "failed")
    assert state["narration_error"] == "TIMEOUT"
    presenter.release.set()  # o job atrasado termina agora
    wait_for(lambda: len(presenter.contexts) >= 1)
    import time

    time.sleep(0.5)
    late = _state(client, auth, pid)
    assert late["narration_status"] == "failed" and late["text"] is None  # resultado atrasado descartado
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202  # nova tentativa


def test_recover_interrupted_on_boot(app_factory, owner, clean_db, videos):
    client = app_factory()
    auth = _login(client, owner)
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_status = 'processing', audio_status = 'processing', "
                          "narration_started_at = now(), audio_started_at = now()"))
    restarted = app_factory()
    state = _state(restarted, auth, project["id"])
    assert (state["narration_status"], state["narration_error"]) == ("failed", "INTERRUPTED")
    assert (state["audio_status"], state["audio_error"]) == ("failed", "INTERRUPTED")


def test_daily_limit(app_factory, owner, videos):
    client = app_factory(AI_DAILY_LIMIT=1)
    auth = _login(client, owner)
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    pid = project["id"]
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    _wait_status(client, auth, pid, "narration_status", "completed")
    response = client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth)
    assert response.status_code == 429 and response.json()["error"]["code"] == "AI_DAILY_LIMIT"


def test_claim_refused_while_uploading(client, auth, ready_project, clean_db):
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET upload_status = 'uploading'"))
    response = client.post(f"/projects/{ready_project['id']}/narration", headers=auth)
    # upload em andamento: vídeo ainda não está "ready" para gerar
    assert response.status_code == 422 and response.json()["error"]["code"] == "VIDEO_REQUIRED"


def test_regeneration_marks_audio_outdated(client, auth, ready_project, clean_db):
    pid = ready_project["id"]
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_text = 'x', audio_status = 'completed', "
                          "narration_path = 'projects/a/narration.mp3'"))
    client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth)
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert state["audio_status"] == "outdated"


def test_sanitize_output():
    assert sanitize_output("<b>Olá</b> mundo", 100) == "Olá mundo"
    with pytest.raises(PresenterError):
        sanitize_output("   ", 100)
    with pytest.raises(PresenterError):
        sanitize_output("x" * 12001, 12000)


# --- Áudio (Phase 8) -------------------------------------------------------------------------

def test_markdown_to_speech_text():
    speech = markdown_to_speech_text("## Visão geral\nUm **painel** com [link](https://a.b).\n\n"
                                     "## Pontos a confirmar\n- volume diário\n")
    assert "Visão geral." in speech and "painel" in speech and "link" in speech
    assert "**" not in speech and "volume diário" not in speech and "Pontos a confirmar" not in speech


def test_generate_audio(client, auth, ready_project, synthesizer):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nTexto.\n\n## Pontos a confirmar\n- x"},
                 headers=auth)
    response = client.post(f"/projects/{pid}/narration/audio", headers=auth)
    assert response.status_code == 202 and response.json()["job"] == "audio"
    state = _wait_status(client, auth, pid, "audio_status", "completed")
    assert "Pontos a confirmar" not in synthesizer.texts[-1]
    audio = client.get(state["audio_url"])
    assert audio.status_code == 200 and audio.headers["content-type"] == "audio/mpeg"


def test_audio_requires_text(client, auth, ready_project):
    response = client.post(f"/projects/{ready_project['id']}/narration/audio", headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "NARRATION_TEXT_REQUIRED"


def test_audio_unavailable(client, auth, ready_project, synthesizer):
    synthesizer.mode = "unavailable"
    client.patch(f"/projects/{ready_project['id']}", json={"narration_text": "texto"}, headers=auth)
    response = client.post(f"/projects/{ready_project['id']}/narration/audio", headers=auth)
    assert response.status_code == 503 and response.json()["error"]["code"] == "TTS_UNAVAILABLE"


def test_audio_failure(client, auth, ready_project, synthesizer):
    synthesizer.mode = "fail"
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "texto"}, headers=auth)
    client.post(f"/projects/{pid}/narration/audio", headers=auth)
    state = _wait_status(client, auth, pid, "audio_status", "failed")
    assert state["audio_error"] == "TTS_FAILED" and state["audio_url"] is None


@pytest.mark.parametrize("column,code", [("audio_status", "AUDIO_IN_PROGRESS"),
                                         ("narration_status", "NARRATION_IN_PROGRESS")])
def test_audio_conflicts(client, auth, ready_project, clean_db, column, code):
    with clean_db.begin() as conn:
        conn.execute(text(f"UPDATE public.projects SET narration_text = 'x', {column} = 'processing', "
                          "narration_started_at = now(), audio_started_at = now()"))
    response = client.post(f"/projects/{ready_project['id']}/narration/audio", headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == code


def test_edit_after_audio_hides_public_audio(client, auth, ready_project):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    client.post(f"/projects/{pid}/narration/audio", headers=auth)
    _wait_status(client, auth, pid, "audio_status", "completed")
    client.post(f"/projects/{pid}/publish", headers=auth)
    assert client.get(f"/projects/{pid}").json()["narration"]["audio_url"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nnovo"}, headers=auth)
    public = client.get(f"/projects/{pid}").json()
    assert public["narration"]["audio_url"] is None
