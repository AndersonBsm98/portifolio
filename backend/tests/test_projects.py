import uuid

import pytest
from sqlalchemy import text

from tests.conftest import new_project, upload

PUBLIC_FORBIDDEN = {"ai_context", "status", "upload_status", "narration_status", "audio_status", "narration_error",
                    "audio_error", "video", "created_at", "updated_at", "video_path", "narration_path",
                    "thumbnail_path", "video_original_filename"}


def _make_publishable(clean_db, project_id, narration="## Visão geral\nTexto.\n\n## Pontos a confirmar\n- Nenhum ponto pendente."):
    """Simula vídeo pronto + narração direto no banco (o upload real é testado em test_media)."""
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET video_path = :v, upload_status = 'ready', "
                          "narration_text = :n, narration_status = 'completed' WHERE id = :id"),
                     {"v": f"projects/{project_id}/video.mp4", "n": narration, "id": project_id})


def _fake_video_file(client, project_id):
    storage = client.app.state.storage
    path = storage.path_for(uuid.UUID(project_id), __import__("app.integrations.storage.base",
                                                              fromlist=["MediaKind"]).MediaKind.video)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x00\x00\x00\x18ftypmp42fake")


def test_create_draft_with_only_title(client, auth):
    response = client.post("/projects", json={"title": "Só título"}, headers=auth)
    assert response.status_code == 201
    body = response.json()
    assert response.headers["Location"] == f"/projects/{body['id']}"
    assert body["status"] == "draft" and body["upload_status"] == "empty"
    assert body["narration_status"] == "pending" and body["audio_status"] == "none"
    assert body["icon"] == "layers" and body["description"] == "" and body["technologies"] == []
    assert body["video"] is None and body["narration"] == {"text": None, "audio_url": None}


@pytest.mark.parametrize("payload,field", [
    ({"title": "ab"}, "title"),
    ({"title": "x" * 81}, "title"),
    ({"title": "Ok", "description": "d" * 281}, "description"),
    ({"title": "Projeto", "technologies": [f"t{i}" for i in range(9)]}, "technologies"),
    ({"title": "Projeto", "technologies": ["x" * 41]}, "technologies"),
    ({"title": "Projeto", "icon": "<svg/>"}, "icon"),
    ({"title": "Projeto", "icon": "home"}, "icon"),
    ({"title": "Projeto", "technical_spec": "<script>alert(1)</script>"}, "technical_spec"),
    ({"title": "Projeto", "technical_spec": "[x](javascript:alert(1))"}, "technical_spec"),
    ({"title": "Projeto", "ai_context": "a" * 5001}, "ai_context"),
    ({"title": "Projeto", "narration_text": "não pode no create"}, "narration_text"),
    ({"title": "Projeto", "status": "published"}, "status"),
])
def test_create_validation(client, auth, payload, field):
    response = client.post("/projects", json=payload, headers=auth)
    assert response.status_code == 422, response.text
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert any(field in d["field"] for d in response.json()["error"]["details"])


def test_limits_accept_boundaries(client, auth):
    body = new_project(client, auth, title="abc", description="d" * 280, technologies=[f"t{i}" for i in range(8)])
    assert body["title"] == "abc"
    long = new_project(client, auth, title="x" * 80)
    assert len(long["title"]) == 80


def test_technologies_deduplicated_case_insensitive(client, auth):
    body = new_project(client, auth, technologies=["Python", "python", " SQL ", "sql"])
    assert body["technologies"] == ["Python", "SQL"]


def test_patch_and_nullable_fields(client, auth):
    project = new_project(client, auth, ai_context="foco em alertas")
    pid = project["id"]
    response = client.patch(f"/projects/{pid}", json={"title": "Novo título", "icon": "parking"}, headers=auth)
    assert response.status_code == 200 and response.json()["title"] == "Novo título"
    assert client.patch(f"/projects/{pid}", json={"ai_context": None}, headers=auth).json()["ai_context"] is None
    assert client.patch(f"/projects/{pid}", json={"title": None}, headers=auth).status_code == 422
    over = client.patch(f"/projects/{pid}", json={"narration_text": "n" * 12001}, headers=auth)
    assert over.status_code == 422
    ok = client.patch(f"/projects/{pid}", json={"narration_text": "n" * 12000}, headers=auth)
    assert ok.status_code == 200


def test_drafts_hidden_from_public(client, auth):
    project = new_project(client, auth)
    assert client.get("/projects").json() == []
    assert client.get(f"/projects/{project['id']}").status_code == 404
    drafts = client.get("/projects/drafts", headers=auth)
    assert drafts.status_code == 200 and [p["id"] for p in drafts.json()] == [project["id"]]
    assert client.get("/projects/drafts").status_code == 401


def test_invalid_id_is_404(client, auth):
    assert client.get("/projects/nao-e-uuid").status_code == 404
    assert client.get(f"/projects/{uuid.uuid4()}", headers=auth).status_code == 404


def test_invalid_bearer_on_conditional_route_is_401(client, auth):
    project = new_project(client, auth)
    response = client.get(f"/projects/{project['id']}", headers={"Authorization": "Bearer lixo"})
    assert response.status_code == 401


def test_publish_requires_publication_minimums(client, auth):
    draft = client.post("/projects", json={"title": "Rascunho incompleto"}, headers=auth).json()
    response = client.post(f"/projects/{draft['id']}/publish", headers=auth)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "PUBLISH_VALIDATION_FAILED"
    fields = {d["field"] for d in error["details"]}
    assert {"description", "technologies", "video", "narration_text"} <= fields
    assert client.get(f"/projects/{draft['id']}", headers=auth).status_code == 200  # rascunho continua salvo


def test_publish_and_public_shape(client, auth, clean_db):
    project = new_project(client, auth, ai_context="segredo do prompt", icon="parking")
    _make_publishable(clean_db, project["id"])
    _fake_video_file(client, project["id"])
    response = client.post(f"/projects/{project['id']}/publish", headers=auth)
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "published" and response.json()["warnings"] == []
    public = client.get("/projects").json()
    assert len(public) == 1
    item = public[0]
    assert not PUBLIC_FORBIDDEN & set(item)
    assert item["icon"] == "parking" and item["narration"]["text"].startswith("## Visão geral")
    assert item["video_url"].startswith(f"/media/projects/{project['id']}/video?v=")
    detail = client.get(f"/projects/{project['id']}").json()
    assert "ai_context" not in detail
    assert client.post(f"/projects/{project['id']}/publish", headers=auth).json()["error"]["code"] == "ALREADY_PUBLISHED"


def test_publish_warns_on_open_points(client, auth, clean_db):
    project = new_project(client, auth)
    _make_publishable(clean_db, project["id"], "## Visão geral\nx\n\n## Pontos a confirmar\n- Confirmar volume diário")
    _fake_video_file(client, project["id"])
    response = client.post(f"/projects/{project['id']}/publish", headers=auth)
    assert response.status_code == 200
    assert response.json()["warnings"] == ["NARRATION_HAS_OPEN_POINTS"]


def test_legacy_out_of_limit_title_not_truncated_and_blocks_publish(client, auth, clean_db):
    project = new_project(client, auth)
    long_title = "T" * 120
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET title = :t WHERE id = :id"), {"t": long_title, "id": project["id"]})
    _make_publishable(clean_db, project["id"])
    _fake_video_file(client, project["id"])
    assert client.get(f"/projects/{project['id']}", headers=auth).json()["title"] == long_title
    response = client.post(f"/projects/{project['id']}/publish", headers=auth)
    assert response.status_code == 422
    assert {d["field"] for d in response.json()["error"]["details"]} == {"title"}


def test_published_project_cannot_be_emptied(client, auth, clean_db):
    project = new_project(client, auth)
    _make_publishable(clean_db, project["id"])
    _fake_video_file(client, project["id"])
    client.post(f"/projects/{project['id']}/publish", headers=auth)
    for payload in ({"description": ""}, {"technologies": []}, {"narration_text": None}, {"narration_text": "  "}):
        response = client.patch(f"/projects/{project['id']}", json=payload, headers=auth)
        assert response.status_code == 422, payload
    assert client.patch(f"/projects/{project['id']}", json={"description": "Nova"}, headers=auth).status_code == 200


def test_unpublish(client, auth, clean_db):
    project = new_project(client, auth)
    _make_publishable(clean_db, project["id"])
    _fake_video_file(client, project["id"])
    client.post(f"/projects/{project['id']}/publish", headers=auth)
    response = client.post(f"/projects/{project['id']}/unpublish", headers=auth)
    assert response.json()["status"] == "draft" and response.json()["published_at"] is None
    assert client.get("/projects").json() == []


def test_edit_narration_marks_audio_outdated(client, auth, clean_db):
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_text = 'a', audio_status = 'completed', "
                          "narration_path = 'projects/x/narration.mp3' WHERE id = :id"), {"id": project["id"]})
    response = client.patch(f"/projects/{project['id']}", json={"narration_text": "texto novo"}, headers=auth)
    assert response.json()["audio_status"] == "outdated"
    assert response.json()["narration"]["audio_url"] is None


@pytest.mark.parametrize("column,value,code", [("narration_status", "processing", "JOB_IN_PROGRESS"),
                                               ("audio_status", "processing", "JOB_IN_PROGRESS"),
                                               ("upload_status", "uploading", "UPLOAD_IN_PROGRESS")])
def test_busy_blocks_delete(client, auth, clean_db, column, value, code):
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text(f"UPDATE public.projects SET {column} = :v, narration_started_at = now(), "
                          f"audio_started_at = now() WHERE id = :id"), {"v": value, "id": project["id"]})
    response = client.delete(f"/projects/{project['id']}", headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == code


def test_patch_narration_blocked_while_processing(client, auth, clean_db):
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_status = 'processing', narration_started_at = now() "
                          "WHERE id = :id"), {"id": project["id"]})
    response = client.patch(f"/projects/{project['id']}", json={"narration_text": "x"}, headers=auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NARRATION_IN_PROGRESS"


def test_delete_removes_record(client, auth):
    project = new_project(client, auth)
    assert client.delete(f"/projects/{project['id']}", headers=auth).status_code == 204
    assert client.get(f"/projects/{project['id']}", headers=auth).status_code == 404


def test_public_list_order_by_published_at(client, auth, clean_db):
    ids = []
    for title in ("Primeiro", "Segundo"):
        project = new_project(client, auth, title=title)
        _make_publishable(clean_db, project["id"])
        _fake_video_file(client, project["id"])
        client.post(f"/projects/{project['id']}/publish", headers=auth)
        ids.append(project["id"])
    assert [p["id"] for p in client.get("/projects").json()] == list(reversed(ids))
