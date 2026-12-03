"""Fluxo ponta a ponta do estúdio com IA e TTS falsos (SC-010 incluído)."""

from tests.conftest import new_project, upload, wait_for


def test_full_studio_flow(client, auth, videos):
    project = new_project(client, auth, title="Midas Park", ai_context="Destacar alertas")
    pid = project["id"]
    assert upload(client, pid, videos["valid"], auth).json()["upload_status"] == "ready"
    assert client.post(f"/projects/{pid}/narration", headers=auth).status_code == 202
    wait_for(lambda: client.get(f"/projects/{pid}/narration", headers=auth).json()["narration_status"] == "completed")
    client.patch(f"/projects/{pid}", json={"narration_text": "## Visão geral\nRevisado pelo proprietário."},
                 headers=auth)
    assert client.post(f"/projects/{pid}/narration/audio", headers=auth).status_code == 202
    wait_for(lambda: client.get(f"/projects/{pid}/narration", headers=auth).json()["audio_status"] == "completed")
    assert client.post(f"/projects/{pid}/publish", headers=auth).status_code == 200

    public = client.get(f"/projects/{pid}").json()
    assert public["narration"]["text"].startswith("## Visão geral\nRevisado")
    for key in ("video_url", "thumbnail_url"):
        assert client.get(public[key]).status_code == 200
    assert client.get(public["narration"]["audio_url"]).status_code == 200
    assert client.get(public["video_url"], headers={"Range": "bytes=0-9"}).status_code == 206

    assert client.post(f"/projects/{pid}/unpublish", headers=auth).json()["status"] == "draft"
    assert client.get(f"/projects/{pid}").status_code == 404
    assert client.delete(f"/projects/{pid}", headers=auth).status_code == 204
    assert not (client.app.state.storage.projects_dir / pid).exists()


def test_public_routes_work_without_ai(client, auth, narrator):
    """SC-010/SC-008: nenhuma rota pública depende do serviço de IA nem o chama."""
    narrator.mode = "not_configured:key"
    new_project(client, auth)
    assert client.get("/projects").status_code == 200
    assert client.get("/health").status_code == 200
    assert narrator.calls == 0
