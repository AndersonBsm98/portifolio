"""Cliente e narrador do Gemini com um SDK falso (sem rede). FakeGenaiClient portado da POC 005."""

import json
import uuid
from types import SimpleNamespace

import httpx
import pytest
from google.genai import errors
from pydantic import SecretStr

from app.integrations.ai import gemini, prompts
from app.integrations.ai.base import (
    NarrationFailed,
    NarratorNotConfigured,
    ProjectContext,
)
from app.integrations.ai.gemini import (
    GeminiClient,
    GeminiError,
    GeminiNarrator,
    RemoteFile,
    map_exception,
    scrub,
)
from app.integrations.ai.narration import NARRATION_SCHEMA

SECRET = "AIza" "FAKEchave-de-teste-1234567890abcd"
PROJECT_ID = uuid.UUID("0e07309e-7a90-4c16-9d2a-59151ce67ae1")
NARRATION_JSON = json.dumps({
    "duration_seconds": 41.57, "language": "pt-BR",
    "segments": [
        {"start": "00:00", "end": "00:10", "text": "A aplicação centraliza o controle de entrada e saída dos veículos."},
        {"start": "00:10", "end": "00:25", "text": "O painel mostra a ocupação das vagas e o histórico de cada placa."},
        {"start": "00:25", "end": "00:41", "text": "As tarifas são calculadas automaticamente pelo tempo de permanência."},
    ],
}, ensure_ascii=False)


def make_settings(**kw):
    base = dict(GEMINI_API_KEY=SecretStr(SECRET), GEMINI_MODEL="gemini-3.5-flash-lite", GEMINI_TIMEOUT_SECONDS=10,
                GEMINI_POLL_INTERVAL_SECONDS=1, GEMINI_FREE_TIER_CONFIRMED=True, GEMINI_VIDEO_UPLOAD_AUTHORIZED=True)
    base.update(kw)
    return SimpleNamespace(**base)


def api_error(code, message, status="X", details=None):
    return errors.APIError(code, {"error": {"code": code, "message": message, "status": status,
                                            "details": details or []}})


class Clock:
    def __init__(self):
        self.t = 0.0
        self.sleeps = []

    def __call__(self):
        return self.t

    def sleep(self, s):
        self.sleeps.append(s)
        self.t += s


def response(text=NARRATION_JSON, finish="STOP", block=None):
    return SimpleNamespace(
        text=text,
        candidates=[SimpleNamespace(finish_reason=SimpleNamespace(value=finish))],
        prompt_feedback=SimpleNamespace(block_reason=block) if block else None,
        usage_metadata=SimpleNamespace(prompt_token_count=12544, candidates_token_count=812))


class FakeModels:
    def __init__(self, gen=None):
        self.gen = list(gen or [])
        self.calls = []

    def generate_content(self, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        item = self.gen.pop(0) if self.gen else response()
        if isinstance(item, Exception):
            raise item
        return item


class FakeFiles:
    def __init__(self, states=("PROCESSING", "ACTIVE"), upload_exc=None, delete_exc=None):
        self.states = list(states)
        self.upload_exc = upload_exc
        self.delete_exc = delete_exc
        self.deleted = []
        self.uploads = []

    def _file(self):
        state = self.states.pop(0) if self.states else "ACTIVE"
        return SimpleNamespace(name="files/abc", state=SimpleNamespace(value=state), error=None)

    def upload(self, file, config):
        self.uploads.append(config)
        if self.upload_exc:
            raise self.upload_exc
        return self._file()

    def get(self, name):
        return self._file()

    def delete(self, name):
        if self.delete_exc:
            raise self.delete_exc
        self.deleted.append(name)


class FakeGenaiClient:
    def __init__(self, gen=None, **files_kw):
        self.models = FakeModels(gen)
        self.files = FakeFiles(**files_kw)


def make_client(fake=None, **settings_kw):
    clock = Clock()
    fake = fake or FakeGenaiClient()
    return GeminiClient(make_settings(**settings_kw), client=fake, sleep=clock.sleep, clock=clock), fake, clock


def context(**kw):
    base = dict(title="Midas Park", description="Gestão de estacionamento", technologies=["FastAPI"],
                ai_context="Destaque o cálculo de tarifas.", technical_spec="Arquitetura em camadas.",
                duration_seconds=41.57)
    base.update(kw)
    return ProjectContext(**base)


def make_narrator(fake, **settings_kw):
    settings = make_settings(**settings_kw)
    clock = Clock()
    return GeminiNarrator(settings, client_factory=lambda: GeminiClient(settings, client=fake, sleep=clock.sleep,
                                                                        clock=clock))


# ------------------------------------------------------------------ erros

@pytest.mark.parametrize("exc, code", [
    (api_error(401, "API key not valid"), "KEY_INVALID"),
    (api_error(400, "API key not valid. Please pass a valid API key."), "KEY_INVALID"),
    (api_error(403, "Permission denied"), "PERMISSION_DENIED"),
    (api_error(404, "models/x is no longer available"), "MODEL_UNAVAILABLE"),
    (api_error(429, "Quota exceeded", details=[{"violations": [{"quotaId": "GenerateRequestsPerDayPerProject"}]}]),
     "QUOTA_EXHAUSTED"),
    (api_error(429, "Too many requests", details=[{"retryDelay": "20s"}]), "RATE_LIMITED"),
    (api_error(400, "billing account required"), "BILLING_REQUIRED"),
    (api_error(503, "overloaded"), "SERVER_ERROR"),
    (httpx.ReadTimeout("t"), "TIMEOUT"),
    (httpx.ConnectError("c"), "CONNECTION_FAILED"),
])
def test_map_exception(exc, code):
    assert map_exception(exc, purpose="generation").code == code


def test_missing_key():
    with pytest.raises(GeminiError) as info:
        GeminiClient(make_settings(GEMINI_API_KEY=SecretStr("")), client=FakeGenaiClient())
    assert info.value.code == "KEY_MISSING"


def test_scrub_removes_key():
    text = f"falha com chave {SECRET} e outra AIza" "SyABCDEFGHIJKLMNOPQRSTUV"
    cleaned = scrub(text, SECRET)
    assert SECRET not in cleaned and "AIzaSy" not in cleaned and "[REDACTED]" in cleaned


# ------------------------------------------------------------------ novas tentativas e troca de modelo

def test_one_retry_on_connection_failure():
    client, fake, clock = make_client(FakeGenaiClient(gen=[httpx.ConnectError("c"), response()]))
    client.generate(["x"], None)
    assert len(fake.models.calls) == 2 and clock.sleeps == [5.0]


def test_no_second_retry():
    client, fake, _ = make_client(FakeGenaiClient(gen=[httpx.ConnectError("c"), httpx.ConnectError("c")]))
    with pytest.raises(GeminiError) as info:
        client.generate(["x"], None)
    assert info.value.code == "CONNECTION_FAILED" and len(fake.models.calls) == 2


@pytest.mark.parametrize("exc", [
    api_error(429, "Too many requests", details=[{"retryDelay": "2s"}]),
    api_error(429, "Quota", details=[{"violations": [{"quotaId": "PerDay"}]}]),
    httpx.ReadTimeout("t"),
])
def test_no_retry_for_rate_quota_timeout(exc):
    client, fake, _ = make_client(FakeGenaiClient(gen=[exc]))
    with pytest.raises(GeminiError):
        client.generate(["x"], None)
    assert len(fake.models.calls) == 1


def test_single_model_switch_within_allowlist():
    fake = FakeGenaiClient(gen=[api_error(404, "model not available"), response()])
    client, _, _ = make_client(fake, GEMINI_MODEL="gemini-2.5-flash-lite")
    generation = client.generate(["x"], None)
    assert [c["model"] for c in fake.models.calls] == ["gemini-2.5-flash-lite", "gemini-3.5-flash-lite"]
    assert generation.model == "gemini-3.5-flash-lite"


def test_no_second_switch():
    fake = FakeGenaiClient(gen=[api_error(404, "model gone"), api_error(404, "model gone")])
    client, _, _ = make_client(fake)
    with pytest.raises(GeminiError) as info:
        client.generate(["x"], None)
    assert info.value.code == "NO_FREE_MODEL" and len(fake.models.calls) == 2


@pytest.mark.parametrize("resp, code", [
    (response(finish="SAFETY"), "BLOCKED"),
    (response(block="PROHIBITED_CONTENT"), "BLOCKED"),
    (response(text=""), "EMPTY_RESPONSE"),
])
def test_blocked_and_empty(resp, code):
    client, _, _ = make_client(FakeGenaiClient(gen=[resp]))
    with pytest.raises(GeminiError) as info:
        client.generate(["x"], None)
    assert info.value.code == code


# ------------------------------------------------------------------ arquivo remoto

def test_wait_active_and_delete(tmp_path):
    client, fake, _ = make_client()
    remote = RemoteFile()
    with client.remote_video(tmp_path / "v.mp4", "nocturne-x", remote) as active:
        assert active.state.value == "ACTIVE"
    assert remote.deleted is True and fake.files.deleted == ["files/abc"]


def test_file_failed_still_deletes(tmp_path):
    client, fake, _ = make_client(FakeGenaiClient(states=("PROCESSING", "FAILED")))
    remote = RemoteFile()
    with pytest.raises(GeminiError) as info:
        with client.remote_video(tmp_path / "v.mp4", "n", remote):
            pass
    assert info.value.code == "FILE_PROCESSING_FAILED" and fake.files.deleted == ["files/abc"]


def test_file_processing_timeout(tmp_path):
    client, fake, _ = make_client(FakeGenaiClient(states=["PROCESSING"] * 50))
    with pytest.raises(GeminiError) as info:
        with client.remote_video(tmp_path / "v.mp4", "n", RemoteFile()):
            pass
    assert info.value.code == "FILE_PROCESSING_TIMEOUT" and fake.files.deleted


def test_delete_even_when_generation_fails(tmp_path):
    fake = FakeGenaiClient(gen=[api_error(400, "API key not valid")])
    narrator = make_narrator(fake)
    with pytest.raises(NarrationFailed) as info:
        narrator.narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert info.value.code == "KEY_INVALID" and fake.files.deleted == ["files/abc"]


def test_upload_failure_maps_to_upload_failed(tmp_path):
    fake = FakeGenaiClient(upload_exc=api_error(500, "boom"))
    narrator = make_narrator(fake)
    with pytest.raises(NarrationFailed) as info:
        narrator.narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert info.value.code == "UPLOAD_FAILED"


# ------------------------------------------------------------------ narrador

def test_narrate_ok_stages_and_config(tmp_path):
    fake = FakeGenaiClient()
    stages = []
    result = make_narrator(fake).narrate(tmp_path / "v.mp4", context(), PROJECT_ID, stages.append)
    assert stages == ["uploading", "processing_remote", "generating", "validating_response"]
    assert result.model == "gemini-3.5-flash-lite" and result.remote_file_deleted
    assert result.input_tokens == 12544 and result.output_tokens == 812
    assert len(result.document["segments"]) == 3 and result.document["duration_seconds"] == 41.57
    call = fake.models.calls[0]
    assert call["config"].system_instruction == prompts.NARRATION_SYSTEM_PROMPT
    assert call["config"].response_json_schema == NARRATION_SCHEMA
    assert not getattr(call["config"], "tools", None)
    assert fake.files.uploads[0]["display_name"] == "nocturne-0e07309e"


def test_narrate_invalid_timestamps(tmp_path):
    bad = json.loads(NARRATION_JSON)
    bad["segments"][2]["end"] = "00:59"
    fake = FakeGenaiClient(gen=[response(text=json.dumps(bad, ensure_ascii=False))])
    with pytest.raises(NarrationFailed) as info:
        make_narrator(fake).narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert info.value.code == "TIMESTAMPS_INCONSISTENT" and fake.files.deleted


def test_narrate_invalid_json(tmp_path):
    fake = FakeGenaiClient(gen=[response(text="não é json")])
    with pytest.raises(NarrationFailed) as info:
        make_narrator(fake).narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert info.value.code == "INVALID_JSON"


@pytest.mark.parametrize("settings_kw, item", [
    ({"GEMINI_API_KEY": SecretStr("")}, "key"),
    ({"GEMINI_FREE_TIER_CONFIRMED": False}, "free_tier"),
    ({"GEMINI_VIDEO_UPLOAD_AUTHORIZED": False}, "upload_authorization"),
    ({"GEMINI_MODEL": "gemini-2.5-pro"}, "model"),
])
def test_health_check(settings_kw, item):
    with pytest.raises(NarratorNotConfigured) as info:
        GeminiNarrator(make_settings(**settings_kw)).health_check()
    assert info.value.item == item


def test_health_check_ok():
    GeminiNarrator(make_settings()).health_check()


def test_failure_detail_never_contains_key(tmp_path):
    fake = FakeGenaiClient(gen=[api_error(400, f"API key not valid: {SECRET}")])
    with pytest.raises(NarrationFailed) as info:
        make_narrator(fake).narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert SECRET not in (info.value.detail or "") and SECRET not in str(info.value)


# ------------------------------------------------------------------ configuração por modelo (feature 008)

@pytest.mark.parametrize("duration,high", [(41.57, True), (300.0, True), (300.1, False)])
def test_tuned_model_config(duration, high):
    config = gemini.generation_config("gemini-3.5-flash-lite", duration)
    assert config.thinking_config.thinking_level.value == "MEDIUM"
    assert (config.media_resolution is not None) is high
    if high:
        assert config.media_resolution.value == "MEDIA_RESOLUTION_HIGH"
    assert config.max_output_tokens == 32768


@pytest.mark.parametrize("model", ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite"])
def test_other_models_are_not_tuned(model):
    config = gemini.generation_config(model, 41.57)
    assert config.thinking_config is None and config.media_resolution is None


def test_switched_model_gets_its_own_config(tmp_path):
    fake = FakeGenaiClient(gen=[api_error(404, "model not found"), response()])
    narrator = gemini.GeminiNarrator(make_settings(),
                                     client_factory=lambda: make_client(fake)[0])
    narrator.narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    first, second = fake.models.calls
    assert first["config"].thinking_config is not None
    assert second["model"] != first["model"] and second["config"].thinking_config is None


def test_generate_accepts_plain_config():
    client, fake, _ = make_client()
    plain = object()
    client.generate(["x"], plain)
    assert fake.models.calls[0]["config"] is plain


def test_scenes_never_reach_logs_or_document(tmp_path, caplog):
    raw = {"scenes": [{"start": "00:00", "end": "00:10", "shows": "cena-sigilosa"}], **json.loads(NARRATION_JSON)}
    fake = FakeGenaiClient(gen=[response(text=json.dumps(raw))])
    with caplog.at_level("DEBUG"):
        result = make_narrator(fake).narrate(tmp_path / "v.mp4", context(), PROJECT_ID, lambda s: None)
    assert "cena-sigilosa" not in caplog.text and "cena-sigilosa" not in json.dumps(result.document)
