import uuid
from urllib.parse import parse_qs, urlparse

import pytest
from sqlalchemy import text

from tests.conftest import new_project, upload


def _temp_files(client):
    return list(client.app.state.storage.temp_root.iterdir())


def test_upload_valid_video(client, auth, videos):
    project = new_project(client, auth)
    response = upload(client, project["id"], videos["valid"], auth, filename="Demo Final.mp4")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["upload_status"] == "ready" and body["duration_seconds"] == 3
    assert body["video"]["original_filename"] == "Demo Final.mp4" and body["video"]["size_bytes"] > 0
    storage = client.app.state.storage
    pid = uuid.UUID(project["id"])
    assert storage.path_for(pid, "video").is_file() and storage.path_for(pid, "thumbnail").is_file()
    assert _temp_files(client) == []


def test_moov_at_end_is_remuxed_to_faststart(client, auth, videos):
    from app.integrations.ai.media_processor import needs_faststart

    assert needs_faststart(videos["moov_end"])
    project = new_project(client, auth)
    assert upload(client, project["id"], videos["moov_end"], auth).status_code == 200
    stored = client.app.state.storage.path_for(uuid.UUID(project["id"]), "video")
    assert not needs_faststart(stored)


@pytest.mark.parametrize("key,filename,ctype,status,code", [
    ("valid", "video.mov", "video/quicktime", 415, "UNSUPPORTED_MEDIA"),
    ("text", "texto.mp4", "video/mp4", 415, "UNSUPPORTED_MEDIA"),
    ("mov", "renamed.mp4", "video/mp4", 422, "VIDEO_INVALID"),
])
def test_invalid_uploads_leave_no_residue(client, auth, videos, key, filename, ctype, status, code):
    project = new_project(client, auth)
    response = upload(client, project["id"], videos[key], auth, filename=filename, content_type=ctype)
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code
    detail = client.get(f"/projects/{project['id']}", headers=auth).json()
    assert detail["upload_status"] == "failed" and detail["video"] is None
    assert not (client.app.state.storage.projects_dir / project["id"]).exists()
    assert _temp_files(client) == []


def test_hevc_rejected(client, auth, videos):
    if "hevc" not in videos:
        pytest.skip("encoder libx265 indisponível")
    project = new_project(client, auth)
    response = upload(client, project["id"], videos["hevc"], auth)
    assert response.status_code == 422
    assert response.json()["error"]["details"] == [{"field": "file", "issue": "codec"}]


def test_too_long(app_factory, owner, videos):
    client = app_factory(MAX_VIDEO_DURATION_SECONDS=5)
    token = client.post("/auth/login", json={"username": owner[0], "password": owner[1]}).json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    project = new_project(client, auth)
    response = upload(client, project["id"], videos["long"], auth)
    assert response.status_code == 422 and response.json()["error"]["code"] == "VIDEO_TOO_LONG"


def test_too_large_by_bytes_read_even_with_fake_content_length(app_factory, owner, videos):
    client = app_factory(MAX_VIDEO_SIZE_MB=1)
    token = client.post("/auth/login", json={"username": owner[0], "password": owner[1]}).json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    project = new_project(client, auth)
    big = b"\x00" * (3 * 1024 * 1024)
    boundary = "XyZ"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.mp4\"\r\n"
            f"Content-Type: video/mp4\r\n\r\n").encode() + big + f"\r\n--{boundary}--\r\n".encode()
    # Content-Length declarado pequeno (falso): a leitura em streaming precisa barrar mesmo assim.
    response = client.post(f"/projects/{project['id']}/video", content=iter([body[i:i + 65536] for i in
                                                                             range(0, len(body), 65536)]),
                           headers={**auth, "Content-Type": f"multipart/form-data; boundary={boundary}"})
    assert response.status_code == 413 and response.json()["error"]["code"] == "VIDEO_TOO_LARGE"
    assert _temp_files(client) == []
    declared = client.post(f"/projects/{project['id']}/video", content=b"x",
                           headers={**auth, "Content-Type": f"multipart/form-data; boundary={boundary}",
                                    "Content-Length": str(10 * 1024 * 1024)})
    assert declared.status_code == 413


def test_failed_replacement_keeps_previous_video(client, auth, videos):
    project = new_project(client, auth)
    assert upload(client, project["id"], videos["valid"], auth).status_code == 200
    bad = upload(client, project["id"], videos["mov"], auth)
    assert bad.status_code == 422
    detail = client.get(f"/projects/{project['id']}", headers=auth).json()
    assert detail["upload_status"] == "ready" and detail["video"] is not None


def test_retry_after_failure(client, auth, videos):
    project = new_project(client, auth)
    assert upload(client, project["id"], videos["text"], auth).status_code == 415
    assert upload(client, project["id"], videos["valid"], auth).json()["upload_status"] == "ready"


def test_replacement_keeps_narration_text(client, auth, videos, clean_db):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    client.patch(f"/projects/{project['id']}", json={"narration_text": "texto curado"}, headers=auth)
    upload(client, project["id"], videos["moov_end"], auth)
    assert client.get(f"/projects/{project['id']}", headers=auth).json()["narration"]["text"] == "texto curado"


def test_concurrent_upload_conflict(client, auth, clean_db, videos):
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET upload_status = 'uploading' WHERE id = :id"), {"id": project["id"]})
    response = upload(client, project["id"], videos["valid"], auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "UPLOAD_IN_PROGRESS"


def test_upload_blocked_while_generating(client, auth, clean_db, videos):
    project = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET narration_status = 'processing', narration_started_at = now() "
                          "WHERE id = :id"), {"id": project["id"]})
    response = upload(client, project["id"], videos["valid"], auth)
    assert response.status_code == 409 and response.json()["error"]["code"] == "JOB_IN_PROGRESS"


def test_boot_recovers_interrupted_uploads(app_factory, owner, clean_db, videos):
    client = app_factory()
    token = client.post("/auth/login", json={"username": owner[0], "password": owner[1]}).json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    with_video = new_project(client, auth)
    upload(client, with_video["id"], videos["valid"], auth)
    without = new_project(client, auth)
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE public.projects SET upload_status = 'uploading'"))
    restarted = app_factory()
    statuses = {p: restarted.get(f"/projects/{p}", headers=auth).json()["upload_status"]
                for p in (with_video["id"], without["id"])}
    assert statuses == {with_video["id"]: "ready", without["id"]: "failed"}


def _signed_video_url(client, auth, project_id):
    return client.get(f"/projects/{project_id}", headers=auth).json()["video"]["url"]


def test_draft_media_requires_signature(client, auth, videos):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    url = _signed_video_url(client, auth, project["id"])
    assert "sig=" in url and "exp=" in url
    response = client.get(url)
    assert response.status_code == 200
    assert response.headers["content-type"] == "video/mp4"
    assert response.headers["cache-control"] == "private, no-store"
    assert client.get(f"/media/projects/{project['id']}/video").status_code == 404
    query = parse_qs(urlparse(url).query)
    tampered = f"/media/projects/{project['id']}/video?exp={query['exp'][0]}&sig=AAAA{query['sig'][0][4:]}"
    assert client.get(tampered).status_code == 404
    expired = f"/media/projects/{project['id']}/video?exp=1&sig={query['sig'][0]}"
    assert client.get(expired).status_code == 404
    other_kind = url.replace("/video?", "/thumbnail?")
    assert client.get(other_kind).status_code == 404


def test_range_requests(client, auth, videos):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    url = _signed_video_url(client, auth, project["id"])
    partial = client.get(url, headers={"Range": "bytes=0-99"})
    assert partial.status_code == 206
    assert partial.headers["content-range"].startswith("bytes 0-99/")
    assert partial.headers["accept-ranges"] == "bytes" and len(partial.content) == 100
    size = int(partial.headers["content-range"].split("/")[1])
    bad = client.get(url, headers={"Range": f"bytes={size + 10}-"})
    assert bad.status_code == 416 and bad.json()["error"]["code"] == "RANGE_NOT_SATISFIABLE"
    assert bad.headers["content-range"] == f"bytes */{size}"


def test_published_media_is_public_and_cacheable(client, auth, videos, clean_db):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    client.patch(f"/projects/{project['id']}", json={"narration_text": "## Visão geral\nok"}, headers=auth)
    assert client.post(f"/projects/{project['id']}/publish", headers=auth).status_code == 200
    public = client.get(f"/projects/{project['id']}").json()
    response = client.get(public["video_url"])
    assert response.status_code == 200 and response.headers["cache-control"] == "public, max-age=3600"
    assert client.get(public["thumbnail_url"]).headers["content-type"] == "image/webp"


@pytest.mark.parametrize("path", ["/media/projects/../../.env/video", "/media/projects/..%2F..%2F.env/video",
                                  "/media/projects/abc/video", "/media/projects/%2e%2e/video"])
def test_media_path_traversal(client, path):
    assert client.get(path).status_code == 404


def test_unknown_media_kind(client, auth, videos):
    project = new_project(client, auth)
    assert client.get(f"/media/projects/{project['id']}/env").status_code == 404


def test_delete_removes_media_folder(client, auth, videos):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    folder = client.app.state.storage.projects_dir / project["id"]
    assert folder.exists()
    assert client.delete(f"/projects/{project['id']}", headers=auth).status_code == 204
    assert not folder.exists()
