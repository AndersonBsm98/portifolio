import os
import time
import uuid

import pytest

from app.core.security import sign_media, verify_media_signature
from app.integrations.storage.base import MediaKind
from app.integrations.storage.local import LocalMediaStorage


@pytest.fixture
def storage(tmp_path):
    return LocalMediaStorage(tmp_path / "video")


def test_paths_only_from_uuid(storage):
    pid = uuid.uuid4()
    assert storage.path_for(pid, MediaKind.video) == storage.root / "projects" / str(pid) / "video.mp4"
    assert storage.relative_path(pid, MediaKind.audio) == f"projects/{pid}/narration.mp3"
    for bad in ("../../etc", "..", "abc", f"{pid}/../.."):
        with pytest.raises(ValueError):
            storage.path_for(bad, MediaKind.video)


def test_save_from_temp_is_move(storage):
    pid = uuid.uuid4()
    temp = storage.temp_path(".mp4")
    temp.write_bytes(b"conteudo")
    relative = storage.save_from_temp(pid, MediaKind.video, temp)
    assert relative == f"projects/{pid}/video.mp4"
    assert not temp.exists() and storage.exists(pid, MediaKind.video)
    # substituição
    temp2 = storage.temp_path(".mp4")
    temp2.write_bytes(b"novo")
    storage.save_from_temp(pid, MediaKind.video, temp2)
    assert storage.path_for(pid, MediaKind.video).read_bytes() == b"novo"


def test_save_rejects_temp_outside_root(storage, tmp_path):
    outside = tmp_path / "fora.mp4"
    outside.write_bytes(b"x")
    with pytest.raises(ValueError):
        storage.save_from_temp(uuid.uuid4(), MediaKind.video, outside)


def test_delete_project(storage):
    pid = uuid.uuid4()
    temp = storage.temp_path()
    temp.write_bytes(b"x")
    storage.save_from_temp(pid, MediaKind.thumbnail, temp)
    storage.delete_project(pid)
    assert not (storage.projects_dir / str(pid)).exists()
    storage.delete_project(pid)  # idempotente


def test_cleanup_old_temp_and_orphans(storage):
    old = storage.temp_path(".part")
    old.write_bytes(b"x")
    past = time.time() - 25 * 3600
    os.utime(old, (past, past))
    fresh = storage.temp_path(".part")
    fresh.write_bytes(b"x")
    keep, orphan = uuid.uuid4(), uuid.uuid4()
    for pid in (keep, orphan):
        temp = storage.temp_path()
        temp.write_bytes(b"x")
        storage.save_from_temp(pid, MediaKind.video, temp)
    (storage.projects_dir / "nao-uuid").mkdir()
    removed = storage.cleanup({keep})
    assert removed == {"temp": 1, "orphans": 1}
    assert not old.exists() and fresh.exists()
    assert storage.exists(keep, MediaKind.video) and not storage.exists(orphan, MediaKind.video)
    assert (storage.projects_dir / "nao-uuid").exists()


def test_media_signature(settings):
    pid = uuid.uuid4()
    exp, sig = sign_media(pid, "video", settings)
    assert verify_media_signature(pid, "video", exp, sig, settings)
    assert not verify_media_signature(pid, "audio", exp, sig, settings)
    assert not verify_media_signature(uuid.uuid4(), "video", exp, sig, settings)
    assert not verify_media_signature(pid, "video", exp + 1, sig, settings)
    assert not verify_media_signature(pid, "video", exp, sig[:-2] + "AA", settings)
    assert not verify_media_signature(pid, "video", None, None, settings)
    old_exp, old_sig = sign_media(pid, "video", settings, ttl_minutes=-1)
    assert not verify_media_signature(pid, "video", old_exp, old_sig, settings)
