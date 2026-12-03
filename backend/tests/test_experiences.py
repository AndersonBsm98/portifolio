import uuid

import pytest

ITEM = {"kind": "education", "period": "dez. 2026", "title": "Pós", "organization": "UNOPAR", "summary": "Em andamento."}


def test_create_list_delete(client, auth):
    created = client.post("/experiences", json=ITEM, headers=auth)
    assert created.status_code == 201, created.text
    item = created.json()
    assert client.get("/experiences").json() == [item]  # leitura pública
    assert client.delete(f"/experiences/{item['id']}", headers=auth).status_code == 204
    assert client.get("/experiences").json() == []


def test_writes_require_login(client, auth):
    assert client.post("/experiences", json=ITEM).status_code == 401
    item = client.post("/experiences", json=ITEM, headers=auth).json()
    assert client.delete(f"/experiences/{item['id']}").status_code == 401
    assert len(client.get("/experiences").json()) == 1


def test_only_one_current_and_it_comes_first(client, auth):
    work = {**ITEM, "kind": "work"}
    for title, current in (("A", True), ("B", True), ("C", False)):
        assert client.post("/experiences", json={**work, "title": title, "current": current},
                           headers=auth).status_code == 201
    assert [(i["title"], i["current"]) for i in client.get("/experiences").json()] == [
        ("B", True), ("C", False), ("A", False)]


@pytest.mark.parametrize("patch", [{"kind": "x"}, {"kind": "certification"}, {"title": "  "}, {"summary": "a" * 501}, {"extra": 1},
                                   {"credential_url": "https://a.com"}])
def test_validation(client, auth, patch):
    response = client.post("/experiences", json={**ITEM, **patch}, headers=auth)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_delete_missing(client, auth):
    response = client.delete(f"/experiences/{uuid.uuid4()}", headers=auth)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "EXPERIENCE_NOT_FOUND"
