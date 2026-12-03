import pytest
from pydantic import ValidationError

from tests.conftest import make_settings


def test_settings_rejects_short_secret(tmp_path):
    with pytest.raises(ValidationError, match="32 bytes"):
        make_settings(tmp_path, JWT_SECRET_KEY="curta")
    with pytest.raises(ValidationError, match="32 bytes"):
        make_settings(tmp_path, MEDIA_SIGNING_KEY="curta")


def test_settings_rejects_wildcard_cors(tmp_path):
    with pytest.raises(ValidationError):
        make_settings(tmp_path, CORS_ORIGINS="*")


def test_settings_parses_cors_list_and_ignores_unknown_env(tmp_path, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://exemplo.supabase.co")  # variável extra do .env real
    settings = make_settings(tmp_path, CORS_ORIGINS="http://a.test, http://b.test")
    assert settings.CORS_ORIGINS == ["http://a.test", "http://b.test"]


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_security_headers_and_request_id(client):
    response = client.get("/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["Referrer-Policy"] == "no-referrer"
    assert response.headers["X-Request-ID"]


def test_unknown_route_uses_error_envelope(client):
    response = client.get("/nao-existe")
    assert response.status_code == 404
    assert set(response.json()["error"]) >= {"code", "message"}


def test_validation_error_envelope(client):
    response = client.post("/auth/login", json={"username": "x"})
    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "VALIDATION_ERROR"
    assert any(d["field"] == "username" for d in body["details"])


def test_docs_available(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_cors_allows_configured_origin_only(client):
    ok = client.options("/projects", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = client.options("/projects", headers={"Origin": "http://evil.test", "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in bad.headers


def test_deep_health_requires_token(client, auth):
    assert client.get("/health?deep=1").status_code == 401
    response = client.get("/health?deep=1", headers=auth)
    assert response.status_code == 200
    assert response.json()["checks"]["database"] == "ok"
