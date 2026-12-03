"""O OpenAPI e as respostas seguem specs/001-portfolio-backend/contracts/rest-api.md."""

from tests.conftest import new_project, upload
from tests.test_projects import PUBLIC_FORBIDDEN

CONTRACT_ROUTES = {
    ("post", "/auth/login"), ("get", "/auth/me"),
    ("get", "/projects"), ("post", "/projects"), ("get", "/projects/drafts"),
    ("get", "/projects/{project_id}"), ("patch", "/projects/{project_id}"), ("delete", "/projects/{project_id}"),
    ("post", "/projects/{project_id}/video"),
    ("post", "/projects/{project_id}/narration"), ("get", "/projects/{project_id}/narration"),
    ("post", "/projects/{project_id}/narration/audio"),
    ("post", "/projects/{project_id}/publish"), ("post", "/projects/{project_id}/unpublish"),
    ("get", "/experiences"), ("post", "/experiences"), ("delete", "/experiences/{experience_id}"),
    ("get", "/certifications"), ("post", "/certifications"),
    ("put", "/certifications/{certification_id}"), ("delete", "/certifications/{certification_id}"),
    ("get", "/media/projects/{project_id}/{kind}"), ("get", "/health"),
}


def test_openapi_matches_contract(client):
    spec = client.get("/openapi.json").json()
    routes = {(method, path) for path, ops in spec["paths"].items() for method in ops}
    assert routes == CONTRACT_ROUTES
    upload_op = spec["paths"]["/projects/{project_id}/video"]["post"]
    assert "multipart/form-data" in upload_op["requestBody"]["content"]


def test_public_never_exposes_private_fields(client, auth, videos):
    project = new_project(client, auth, ai_context="interno", icon="bar")
    upload(client, project["id"], videos["valid"], auth)
    client.patch(f"/projects/{project['id']}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    client.post(f"/projects/{project['id']}/publish", headers=auth)
    for item in (client.get("/projects").json()[0], client.get(f"/projects/{project['id']}").json()):
        assert not PUBLIC_FORBIDDEN & set(item)
        assert item["icon"] == "bar"


def test_private_exposes_all_badge_states(client, auth):
    project = new_project(client, auth)
    body = client.get(f"/projects/{project['id']}", headers=auth).json()
    assert {"status", "upload_status", "narration_status", "audio_status"} <= set(body)


def test_errors_follow_envelope(client, auth):
    for response in (client.get("/projects/drafts"), client.get("/projects/nao-uuid"),
                     client.post("/projects", json={}, headers=auth)):
        assert response.status_code >= 400
        error = response.json()["error"]
        assert isinstance(error["code"], str) and isinstance(error["message"], str)


def test_openapi_narration_feature_006(tmp_path):
    """Sem banco: só gera o OpenAPI (o lifespan não roda)."""
    from app.main import create_app
    from tests.conftest import make_settings
    from tests.fakes import FakeNarrator

    spec = create_app(make_settings(tmp_path), narrator=FakeNarrator()).openapi()
    state = spec["components"]["schemas"]["NarrationState"]["properties"]
    for field in ("narration_error_message", "narration_stage", "model", "metrics", "draft", "draft_updated_at",
                  "approved", "approved_at"):
        assert field in state, field
    post = spec["paths"]["/projects/{project_id}/narration"]["post"]["responses"]
    assert "PROJECT_PUBLISHED" not in post["409"]["description"]
    assert "AI_NOT_CONFIGURED" in post["503"]["description"]
    draft = spec["paths"]["/projects/{project_id}/narration/draft"]["put"]
    assert draft["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/DraftUpdate")
    assert "NARRATION_SEGMENT_COUNT" in draft["responses"]["422"]["description"]
    approve = spec["paths"]["/projects/{project_id}/narration/approve"]["post"]["responses"]
    assert "NARRATION_IN_PROGRESS" in approve["409"]["description"]
    public = spec["components"]["schemas"]["NarrationPublic"]["properties"]
    assert {"segments", "format"} <= set(public)
