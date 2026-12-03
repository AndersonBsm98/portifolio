import logging

from app.core.exceptions import redact
from tests.conftest import new_project, upload


def test_logs_never_contain_secrets(client, owner, videos, caplog, settings):
    caplog.set_level(logging.INFO, logger="nocturne")
    login = client.post("/auth/login", json={"username": owner[0], "password": owner[1]})
    token = login.json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    client.post("/auth/login", json={"username": owner[0], "password": "senha-errada-xyz"})
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    text = caplog.text
    for secret in (owner[1], "senha-errada-xyz", token, settings.JWT_SECRET_KEY, settings.MEDIA_SIGNING_KEY,
                   settings.DATABASE_URL):
        assert secret not in text
    assert "login_success user=an***" in text and "video_upload_completed" in text


def test_redact_patterns():
    assert "segredo" not in redact("password=segredo")
    assert "abc.def" not in redact("Authorization: Bearer abc.def")
    assert "user:pass" not in redact("postgresql+psycopg://user:pass@host/db")
    assert "eyJhbGciOi" not in redact("token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig")


def test_unhandled_error_returns_generic_500(client, monkeypatch):
    from app.projects import repository

    def boom(*_, **__):
        raise RuntimeError("detalhe interno secreto")

    monkeypatch.setattr(repository, "list_published", boom)
    response = client.get("/projects")
    assert response.status_code == 500
    assert response.json() == {"error": {"code": "INTERNAL_ERROR", "message": "Erro inesperado."}}
    assert response.headers["X-Request-ID"]
    assert "secreto" not in response.text


def test_gemini_failure_logs_only_code_and_time(client, auth, videos, narrator, caplog):
    """T060: falha KEY_INVALID registra project_id, etapa, código e tempo; nunca a chave nem a resposta."""
    from tests.conftest import wait_for

    caplog.set_level(logging.INFO, logger="nocturne")
    fake_key = "AIza" "FAKEchave-no-log-0123456789abcdefgh"
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    narrator.mode = "fail:KEY_INVALID"
    client.post(f"/projects/{project['id']}/narration", headers=auth)
    wait_for(lambda: "narration_failed" in caplog.text)
    line = next(r.getMessage() for r in caplog.records if "narration_failed" in r.getMessage())
    assert f"project_id={project['id']}" in line and "code=KEY_INVALID" in line and "seconds=" in line
    assert "stage=" in line and "falha simulada" not in line
    assert fake_key not in caplog.text


def test_redact_google_key():
    assert "AIzaSy" not in redact("chave AIza" "SyABCDEFGHIJKLMNOPQRSTUVWX")
    assert "segredo123" not in redact("https://generativelanguage.googleapis.com/v1?key=segredo123&x=1")
    assert "abc" not in redact("x-goog-api-key: abc")
