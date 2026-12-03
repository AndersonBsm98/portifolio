"""Segredo e gratuidade do Gemini (feature 006, US5 — T059). Os 3 primeiros não usam banco."""

import logging

import pytest
from pydantic import SecretStr, ValidationError

from app.core.config import Settings
from app.core.exceptions import redact, setup_logging
from app.integrations.ai.base import NarrationFailed
from tests.conftest import make_settings, new_project, upload, wait_for
from tests.test_gemini import FakeGenaiClient, api_error, context, make_narrator

FAKE_KEY = "AIza" "FAKEsegredo-de-teste-0123456789abcdef"


def test_model_outside_allowlist_is_refused(tmp_path):
    with pytest.raises(ValidationError):
        make_settings(tmp_path, GEMINI_MODEL="gemini-2.5-pro")
    with pytest.raises(ValidationError):
        make_settings(tmp_path, GEMINI_MODEL="gemini-3.5-flash")
    assert make_settings(tmp_path, GEMINI_MODEL="models/gemini-3.5-flash-lite").GEMINI_MODEL == "gemini-3.5-flash-lite"


def test_settings_repr_hides_key(tmp_path):
    settings = make_settings(tmp_path, GEMINI_API_KEY=FAKE_KEY)
    assert isinstance(settings.GEMINI_API_KEY, SecretStr)
    assert FAKE_KEY not in repr(settings) and FAKE_KEY not in str(settings.model_dump())


def test_gemini_error_detail_never_reaches_logs(tmp_path, caplog):
    setup_logging("INFO")
    fake = FakeGenaiClient(gen=[api_error(400, f"API key not valid: {FAKE_KEY}")])
    with pytest.raises(NarrationFailed) as info:
        make_narrator(fake).narrate(tmp_path / "v.mp4", context(), __import__("uuid").uuid4(), lambda s: None)
    with caplog.at_level(logging.INFO, logger="nocturne"):
        logging.getLogger("nocturne.jobs").warning("narration_failed detail=%s url=https://x?key=%s",
                                                   info.value.detail, FAKE_KEY)
    assert FAKE_KEY not in caplog.text and FAKE_KEY not in (info.value.detail or "")
    assert FAKE_KEY not in redact(f"x-goog-api-key: {FAKE_KEY}")


def test_state_and_health_do_not_expose_key(app_factory, owner, videos, narrator):
    client = app_factory(GEMINI_API_KEY=FAKE_KEY)
    token = client.post("/auth/login", json={"username": owner[0], "password": owner[1]}).json()["access_token"]
    auth = {"Authorization": f"Bearer {token}"}
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    narrator.mode = "fail:KEY_INVALID"
    client.post(f"/projects/{project['id']}/narration", headers=auth)
    state = wait_for(lambda: (s := client.get(f"/projects/{project['id']}/narration", headers=auth))
                     .json()["narration_status"] == "failed" and s)
    health = client.get("/health?deep=1", headers=auth)
    for body in (state.text, health.text, client.get("/openapi.json").text):
        assert FAKE_KEY not in body
    assert health.json()["checks"]["ai"] in ("ok", "not_configured")


@pytest.mark.parametrize("item", ["free_tier", "upload_authorization", "model"])
def test_not_configured_items(client, auth, videos, narrator, item):
    project = new_project(client, auth)
    upload(client, project["id"], videos["valid"], auth)
    narrator.mode = f"not_configured:{item}"
    response = client.post(f"/projects/{project['id']}/narration", headers=auth)
    assert response.status_code == 503
    error = response.json()["error"]
    assert error["code"] == "AI_NOT_CONFIGURED" and error["details"][0]["field"] == item


def test_real_settings_default_is_not_configured(tmp_path):
    """Sem as duas confirmações do proprietário, o narrador real recusa (sem rede)."""
    from app.integrations.ai.base import NarratorNotConfigured
    from app.integrations.ai.gemini import GeminiNarrator

    settings = Settings(_env_file=None, DATABASE_URL="postgresql://x/y", JWT_SECRET_KEY="x" * 48,
                        MEDIA_SIGNING_KEY="m" * 48, STORAGE_ROOT=tmp_path, GEMINI_API_KEY=FAKE_KEY)
    with pytest.raises(NarratorNotConfigured) as info:
        GeminiNarrator(settings).health_check()
    assert info.value.item == "free_tier"
