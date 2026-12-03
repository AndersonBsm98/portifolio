import uuid

import pytest
from sqlalchemy import text

ITEM = {"name": "AZ-900", "issued": "2026-12", "credential_url": "https://learn.microsoft.com/x",
        "issuer": "Microsoft", "type": "Certificação profissional"}
INVALID = [
    ({"name": "  "}, "name"), ({"name": "a" * 121}, "name"), ({"issued": "2026-13"}, "issued"),
    ({"issued": "dez. 2026"}, "issued"), ({"issued": "1949-12"}, "issued"), ({"issued": "2101-01"}, "issued"),
    ({"issued": None}, "issued"), ({"credential_url": "http://a.com"}, "credential_url"),
    ({"credential_url": "https://"}, "credential_url"), ({"credential_url": "javascript:alert(1)"}, "credential_url"),
    ({"credential_url": "https://a.com/" + "x" * 500}, "credential_url"), ({"issuer": " "}, "issuer"),
    ({"issuer": "a" * 121}, "issuer"), ({"type": ""}, "type"), ({"type": "a" * 121}, "type"), ({"extra": 1}, "extra"),
]


def create(client, auth, **over):
    response = client.post("/certifications", json={**ITEM, **over}, headers=auth)
    assert response.status_code == 201, response.text
    return response.json()


def test_list_is_public_and_ordered(client, auth):
    assert client.get("/certifications").json() == []
    for name, issued in (("velha", "2025-01"), ("A", "2026-05"), ("B", "2026-05"), ("nova", "2026-07")):
        create(client, auth, name=name, issued=issued)
    items = client.get("/certifications").json()
    assert [i["name"] for i in items] == ["nova", "B", "A", "velha"]
    assert set(items[0]) == {"id", "name", "issued", "credential_url", "issuer", "type"}
    assert items[0]["issued"] == "2026-07"


def test_create_trims_and_optionals_default_to_null(client, auth):
    response = client.post("/certifications", json={"name": "  X  ", "issued": "2026-01"}, headers=auth)
    assert response.status_code == 201
    item = response.json()
    assert item == {"id": item["id"], "name": "X", "issued": "2026-01", "credential_url": None, "issuer": None,
                    "type": None}
    assert client.get("/certifications").json() == [item]


def test_writes_require_login(client, auth):
    item = create(client, auth)
    url = f"/certifications/{item['id']}"
    assert client.post("/certifications", json=ITEM).status_code == 401
    assert client.put(url, json={**ITEM, "name": "invasor"}).status_code == 401
    assert client.delete(url).status_code == 401
    assert client.get("/certifications").json() == [item]


@pytest.mark.parametrize("method", ["post", "put"])
@pytest.mark.parametrize("patch,field", INVALID)
def test_validation(client, auth, method, patch, field):
    url = "/certifications" if method == "post" else f"/certifications/{create(client, auth)['id']}"
    before = client.get("/certifications").json()
    response = getattr(client, method)(url, json={**ITEM, **patch}, headers=auth)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert [d["field"] for d in error["details"]] == [field]
    assert client.get("/certifications").json() == before


def test_update_replaces_everything(client, auth, clean_db):
    item = create(client, auth)

    def stamps():
        with clean_db.connect() as conn:
            return conn.execute(text("SELECT created_at, updated_at FROM public.certifications")).one()

    before = stamps()
    body = {"name": "Novo", "issued": "2025-03", "credential_url": None, "issuer": None, "type": None}
    response = client.put(f"/certifications/{item['id']}", json=body, headers=auth)
    assert response.status_code == 200
    assert response.json() == {"id": item["id"], **body}
    assert client.get("/certifications").json() == [response.json()]
    after = stamps()
    assert after.created_at == before.created_at and after.updated_at > before.updated_at


def test_delete_then_404_and_update_never_creates(client, auth):
    item = create(client, auth)
    url = f"/certifications/{item['id']}"
    assert client.delete(url, headers=auth).status_code == 204
    for response in (client.delete(url, headers=auth), client.put(url, json=ITEM, headers=auth)):
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "CERTIFICATION_NOT_FOUND"
    assert client.get("/certifications").json() == []
    assert client.delete("/certifications/x", headers=auth).status_code == 422
    assert client.put("/certifications/x", json=ITEM, headers=auth).status_code == 422


def test_database_requires_first_day(clean_db):
    from sqlalchemy.exc import IntegrityError

    with pytest.raises(IntegrityError), clean_db.begin() as conn:
        conn.execute(text("INSERT INTO public.certifications (id, name, issued_on) VALUES (:i, 'x', '2026-07-02')"),
                     {"i": uuid.uuid4()})
