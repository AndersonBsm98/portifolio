"""Matriz de autorização (contrato §5): toda rota privada × credencial inválida → 401."""

import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy import text

from tests.conftest import SECRET, new_project

PRIVATE_ROUTES = [
    ("GET", "/auth/me"),
    ("GET", "/projects/drafts"),
    ("POST", "/projects"),
    ("PATCH", "/projects/{id}"),
    ("DELETE", "/projects/{id}"),
    ("POST", "/projects/{id}/video"),
    ("POST", "/projects/{id}/narration"),
    ("GET", "/projects/{id}/narration"),
    ("POST", "/projects/{id}/narration/audio"),
    ("POST", "/projects/{id}/publish"),
    ("POST", "/projects/{id}/unpublish"),
    ("GET", "/health?deep=1"),
]


def _headers(kind, user_id):
    now = datetime.now(timezone.utc)
    base = {"sub": str(user_id), "iat": int(now.timestamp()), "typ": "access"}
    if kind == "none":
        return {}
    if kind == "invalid":
        return {"Authorization": "Bearer invalido"}
    if kind == "expired":
        token = jwt.encode({**base, "exp": int((now - timedelta(minutes=1)).timestamp())}, SECRET, algorithm="HS256")
        return {"Authorization": f"Bearer {token}"}
    token = jwt.encode({**base, "exp": int((now + timedelta(minutes=5)).timestamp())}, SECRET, algorithm="HS256")
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize("method,path", PRIVATE_ROUTES)
@pytest.mark.parametrize("kind", ["none", "invalid", "expired", "inactive"])
def test_private_routes_reject_bad_credentials(client, auth, clean_db, method, path, kind):
    project = new_project(client, auth)
    with clean_db.connect() as conn:
        user_id = conn.execute(text("SELECT id FROM private.users")).scalar()
    if kind == "inactive":
        with clean_db.begin() as conn:
            conn.execute(text("UPDATE private.users SET is_active = false"))
    url = path.replace("{id}", project["id"])
    body = {"title": "Teste"} if method in ("POST", "PATCH") and path in ("/projects", "/projects/{id}") else None
    response = client.request(method, url, headers=_headers(kind, user_id), json=body)
    assert response.status_code == 401, (method, path, kind, response.text)


@pytest.mark.parametrize("method,path", [r for r in PRIVATE_ROUTES if "{id}" in r[1] or r[1] == "/projects/drafts"])
def test_private_routes_accept_valid_token(client, auth, method, path):
    project = new_project(client, auth)
    url = path.replace("{id}", project["id"])
    response = client.request(method, url, headers=auth, json={"title": "Outro"} if method == "PATCH" else None)
    assert response.status_code != 401, (method, path)


@pytest.mark.parametrize("variant", ["no_sig", "expired", "tampered"])
def test_draft_media_signature_matrix(client, auth, variant):
    project = new_project(client, auth)
    pid = project["id"]
    url = {"no_sig": f"/media/projects/{pid}/video",
           "expired": f"/media/projects/{pid}/video?exp=1&sig=abc",
           "tampered": f"/media/projects/{pid}/video?exp=9999999999&sig=abc"}[variant]
    assert client.get(url).status_code == 404


def test_unknown_project_media(client):
    assert client.get(f"/media/projects/{uuid.uuid4()}/video").status_code == 404
