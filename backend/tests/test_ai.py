import json
import threading
import time
import uuid

import pytest
from sqlalchemy import text

from app.integrations.ai.narration_messages import message_for
from app.integrations.ai.prompts import NARRATION_PROMPT_VERSION
from app.integrations.ai.tts import markdown_to_speech_text
from app.integrations.storage.base import MediaKind
from tests.conftest import new_project, upload, wait_for
from tests.fakes import NARRATOR_STAGES, fake_document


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


def _set_doc(clean_db, pid, doc=None, approved=False):
    doc = doc or fake_document(3.0)
    column = "narration_approved" if approved else "narration_draft"
    with clean_db.begin() as conn:
        conn.execute(text(f"UPDATE public.projects SET {column} = CAST(:d AS JSONB) WHERE id = :id"),
                     {"d": json.dumps(doc), "id": pid})


# --- geração (feature 006, US1) --------------------------------------------------------------

def test_generate_narration_writes_draft(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    response = client.post(f"/projects/{pid}/narration", headers=auth)
    assert response.status_code == 202
    assert response.headers["Location"] == f"/projects/{pid}/narration"
    assert response.json() == {"project_id": pid, "job": "narration", "status": "processing",
                               "status_url": f"/projects/{pid}/narration"}
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert len(state["draft"]["segments"]) == 3 and state["draft"]["source"] == "generated"
    assert state["model"] == "gemini-3.5-flash-lite"
    assert state["metrics"] == {"elapsed_ms": 1234, "input_tokens": 1200, "output_tokens": 150}
    assert state["narration_stage"] is None and state["narration_error_message"] is None
    assert state["prompt_version"] == NARRATION_PROMPT_VERSION and state["narration_generated_at"]
    assert state["approved"] is None and state["text"] is None  # nada fica visível sem aprovação
    assert narrator.videos[-1].name == "video.mp4"


def test_stages_in_order(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    narrator.release.clear()
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    # a etapa gravada no banco é a última informada pelo narrador antes de ele parar no release
    during = _wait_status(client, auth, pid, "narration_stage", "validating_response")
    assert during["narration_status"] == "processing"
    narrator.release.set()
    done = _wait_status(client, auth, pid, "narration_status", "completed")
    assert done["narration_stage"] is None
    assert narrator.stages == list(NARRATOR_STAGES)


def test_claim_sets_initial_stage(client, ready_project):
    from app.core import database
    from app.projects import repository

    pid = uuid.UUID(ready_project["id"])
    with database.session_factory()() as session:
        assert repository.claim_narration(session, pid) is not None
        session.commit()
        assert repository.get(session, pid).narration_stage == "validating_video"


def test_duplicate_request_while_processing(client, auth, ready_project, narrator):
    narrator.release.clear()
    pid = ready_project["id"]
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    second = client.post(f"/projects/{pid}/narration", headers=auth)
    assert second.status_code == 409 and second.json()["error"]["code"] == "NARRATION_IN_PROGRESS"
    narrator.release.set()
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


def test_existing_draft_requires_overwrite(client, auth, ready_project):
    pid = ready_project["id"]
    client.post(f"/projects/{pid}/narration", headers=auth)
    _wait_status(client, auth, pid, "narration_status", "completed")
    again = client.post(f"/projects/{pid}/narration", headers=auth)
    assert again.status_code == 409 and again.json()["error"]["code"] == "NARRATION_EXISTS"
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    _wait_status(client, auth, pid, "narration_status", "completed")


def test_legacy_text_does_not_require_overwrite(client, auth, ready_project):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert state["text"] == "## Visão geral\nok" and state["draft"]


def test_video_required(client, auth):
    project = new_project(client, auth)
    response = client.post(f"/projects/{project['id']}/narration", headers=auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "VIDEO_REQUIRED"


def test_published_project_can_generate(client, auth, ready_project, clean_db):
    pid = ready_project["id"]
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    assert client.post(f"/projects/{pid}/publish", headers=auth).status_code == 200
    _set_doc(clean_db, pid, approved=True)
    approved_before = _state(client, auth, pid)["approved"]
    response = client.post(f"/projects/{pid}/narration", headers=auth)
    assert response.status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert state["text"] == "## Visão geral\nok" and state["approved"] == approved_before and state["draft"]


def test_not_configured_is_refused_before_claim(app_factory, owner, videos, narrator):
    client = app_factory(AI_DAILY_LIMIT=1)
    auth = _login(client, owner)
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    pid = project["id"]
    narrator.mode = "not_configured:key"
    response = client.post(f"/projects/{pid}/narration", headers=auth)
    assert response.status_code == 503
    body = response.json()["error"]
    assert body["code"] == "AI_NOT_CONFIGURED" and body["details"][0]["field"] == "key"
    assert _state(client, auth, pid)["narration_status"] == "pending" and narrator.calls == 0
    narrator.mode = "ok"  # o limite diário (1) não foi consumido
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202


def test_failure_keeps_previous_draft(client, auth, ready_project, narrator, clean_db):
    pid = ready_project["id"]
    previous = fake_document(3.0)
    previous["segments"][0]["text"] = "Rascunho anterior preservado."
    _set_doc(clean_db, pid, previous)
    narrator.mode = "fail:QUOTA_EXHAUSTED"
    assert client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "failed")
    assert state["narration_error"] == "QUOTA_EXHAUSTED"
    assert state["narration_error_message"] == message_for("QUOTA_EXHAUSTED")
    assert state["draft"]["segments"][0]["text"] == "Rascunho anterior preservado."
    assert state["narration_stage"] is None


def test_timeout_discards_late_result_and_allows_retry(app_factory, owner, videos, narrator):
    client = app_factory(AI_JOB_TIMEOUT_SECONDS=1)
    auth = _login(client, owner)
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    pid = project["id"]
    narrator.release.clear()
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "failed")
    assert state["narration_error"] == "TIMEOUT" and state["narration_stage"] is None
    narrator.release.set()  # o job atrasado termina agora
    wait_for(lambda: narrator.calls >= 1)
    time.sleep(0.5)
    late = _state(client, auth, pid)
    assert late["narration_status"] == "failed" and late["draft"] is None  # resultado atrasado descartado
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202  # nova tentativa


def test_recover_interrupted_on_boot(app_factory, owner, clean_db, videos):
    client = app_factory()
    auth = _login(client, owner)
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_status = 'processing', audio_status = 'processing', "
                          "narration_stage = 'generating', narration_started_at = now(), audio_started_at = now()"))
    restarted = app_factory()
    state = _state(restarted, auth, project["id"])
    assert (state["narration_status"], state["narration_error"]) == ("failed", "INTERRUPTED")
    assert (state["audio_status"], state["audio_error"]) == ("failed", "INTERRUPTED")
    with clean_db.begin() as conn:
        assert conn.execute(text("SELECT narration_stage FROM public.projects")).scalar() is None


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


def test_without_token_narrator_is_not_called(client, ready_project, narrator):
    response = client.post(f"/projects/{ready_project['id']}/narration")
    assert response.status_code == 401 and narrator.calls == 0


def test_missing_video_on_disk(client, auth, ready_project, narrator):
    pid = ready_project["id"]
    client.app.state.storage.path_for(uuid.UUID(pid), MediaKind.video).unlink()
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    state = _wait_status(client, auth, pid, "narration_status", "failed")
    assert state["narration_error"] == "VIDEO_NOT_FOUND" and narrator.calls == 0


def test_claim_refused_while_uploading(client, auth, ready_project, clean_db):
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET upload_status = 'uploading'"))
    response = client.post(f"/projects/{ready_project['id']}/narration", headers=auth)
    # upload em andamento: vídeo ainda não está "ready" para gerar
    assert response.status_code == 422 and response.json()["error"]["code"] == "VIDEO_REQUIRED"


def test_generation_does_not_touch_legacy_audio(client, auth, ready_project, clean_db):
    pid = ready_project["id"]
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_text = 'x', audio_status = 'completed', "
                          "narration_path = 'projects/a/narration.mp3'"))
    client.post(f"/projects/{pid}/narration", json={"overwrite": True}, headers=auth)
    state = _wait_status(client, auth, pid, "narration_status", "completed")
    assert state["audio_status"] == "completed" and state["text"] == "x"


# --- voz Piper da narração antiga em Markdown -----------------------------------------------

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


def test_context_sent_to_narrator(client, auth, videos, narrator):
    """T037: o narrador recebe direcionamento, especificação, tecnologias e a duração MEDIDA."""
    project = new_project(client, auth, ai_context="Destacar o cálculo de tarifas.",
                          technical_spec="Arquitetura em camadas com FastAPI.")
    assert upload(client, project["id"], videos["valid"], auth).status_code == 200
    assert client.post(f"/projects/{project['id']}/narration", headers=auth).status_code == 202
    _wait_status(client, auth, project["id"], "narration_status", "completed")
    context = narrator.contexts[-1]
    assert context.ai_context == "Destacar o cálculo de tarifas."
    assert context.technical_spec == "Arquitetura em camadas com FastAPI."
    assert context.technologies == ["Airflow", "Postgres"]
    assert context.duration_seconds is not None and abs(context.duration_seconds - 3.0) < 0.2
