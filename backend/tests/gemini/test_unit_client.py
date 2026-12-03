"""Unit tests da POC 005 (sem rede): configuração, erros, orçamento, seleção de modelo e ciclo do arquivo."""

from types import SimpleNamespace

import httpx
import pytest
from google.genai import errors

from tests.gemini.client import (FREE_VIDEO_FLASH_LITE, GeminiError, GeminiRunner, RemoteFile, _model_base,
                                 map_exception)
from tests.gemini.settings import GeminiSettings

SECRET = "AIza" "-teste-segredo-123456"


def make_settings(**kw) -> GeminiSettings:
    base = {"GEMINI_API_KEY": SECRET, "GEMINI_POLL_INTERVAL_SECONDS": 1, "GEMINI_TIMEOUT_SECONDS": 10}
    base.update(kw)
    return GeminiSettings(_env_file=None, **base)


def api_error(code, message, status="X", details=None):
    return errors.APIError(code, {"error": {"code": code, "message": message, "status": status,
                                            "details": details or []}})


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t

    def sleep(self, s):
        self.t += s


def response(text="ok", finish="STOP", usage=True):
    return SimpleNamespace(
        text=text, model_version="gemini-x-001", response_id="r1",
        candidates=[SimpleNamespace(finish_reason=SimpleNamespace(value=finish))],
        prompt_feedback=None,
        usage_metadata=SimpleNamespace(prompt_token_count=10, candidates_token_count=5, thoughts_token_count=None,
                                       total_token_count=15, traffic_type=SimpleNamespace(value="ON_DEMAND"),
                                       prompt_tokens_details=[SimpleNamespace(modality=SimpleNamespace(value="TEXT"),
                                                                              token_count=10)]) if usage else None)


class FakeModels:
    def __init__(self, gen=None, get=None, listed=()):
        self.gen = list(gen or [])
        self.get_result = get
        self.listed = listed
        self.gen_calls = 0

    def get(self, model):
        if isinstance(self.get_result, Exception):
            raise self.get_result
        if isinstance(self.get_result, dict):
            r = self.get_result.get(model)
            if isinstance(r, Exception):
                raise r
            return r
        return SimpleNamespace(name=f"models/{model}", version="001", display_name=model,
                               input_token_limit=1_000_000, output_token_limit=65536)

    def list(self):
        return iter(self.listed)

    def generate_content(self, model, contents, config):
        self.gen_calls += 1
        item = self.gen.pop(0) if self.gen else response()
        if isinstance(item, Exception):
            raise item
        return item


class FakeFiles:
    def __init__(self, states=("PROCESSING", "PROCESSING", "ACTIVE"), upload_exc=None, delete_exc=None):
        self.states = list(states)
        self.upload_exc = upload_exc
        self.delete_exc = delete_exc
        self.deleted = []

    def _file(self, state):
        return SimpleNamespace(name="files/abc", size_bytes=100, mime_type="video/mp4", sha256_hash="h",
                               expiration_time=None, state=SimpleNamespace(value=state), error=None)

    def upload(self, file, config):
        if self.upload_exc:
            raise self.upload_exc
        return self._file(self.states.pop(0) if len(self.states) > 1 else self.states[0])

    def get(self, name):
        return self._file(self.states.pop(0) if len(self.states) > 1 else self.states[0])

    def delete(self, name):
        self.deleted.append(name)
        if self.delete_exc:
            raise self.delete_exc


def make_runner(models=None, files=None, **kw):
    clock = Clock()
    client = SimpleNamespace(models=models or FakeModels(), files=files or FakeFiles())
    runner = GeminiRunner(make_settings(**kw), client=client, sleep=clock.sleep, clock=clock)
    return runner, client, clock


# ------------------------------------------------------------------ configuração

def test_key_missing_without_calls():
    with pytest.raises(GeminiError) as exc:
        GeminiRunner(make_settings(GEMINI_API_KEY=""), client=SimpleNamespace())
    assert exc.value.code == "KEY_MISSING"


def test_alias_google_api_studio(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("GOOGLE_API_STUDIO", SECRET)
    assert GeminiSettings(_env_file=None).api_key == SECRET


def test_secret_not_in_repr_or_errors():
    s = make_settings()
    assert SECRET not in repr(s) and SECRET not in str(s.model_dump())
    err = map_exception(api_error(400, "API key not valid. Please pass a valid API key."), purpose="text")
    assert SECRET not in str(err) and err.code == "KEY_INVALID"


def test_model_must_be_flash_lite():
    with pytest.raises(ValueError):
        make_settings(GEMINI_MODEL="gemini-2.5-pro")


# ------------------------------------------------------------------ erros

@pytest.mark.parametrize("exc,code,retryable", [
    (api_error(401, "unauthenticated"), "KEY_INVALID", False),
    (api_error(403, "Permission denied on model gemini-2.5-flash-lite"), "MODEL_UNAVAILABLE", False),
    (api_error(403, "Permission denied on resource project"), "PERMISSION_DENIED", False),
    (api_error(404, "not found"), "MODEL_UNAVAILABLE", False),
    (api_error(400, "Billing account required for this request", "FAILED_PRECONDITION"), "BILLING_REQUIRED", False),
    (api_error(400, "Invalid response_json_schema: unsupported field"), "SCHEMA_UNSUPPORTED", False),
    (api_error(400, "The input token count exceeds the maximum"), "TOKEN_LIMIT", False),
    (api_error(503, "overloaded"), "SERVER_ERROR", True),
    (httpx.ReadTimeout("t"), "TIMEOUT", True),
    (httpx.ConnectError("c"), "CONNECTION_FAILED", True),
])
def test_map_exception(exc, code, retryable):
    err = map_exception(exc, purpose="text", model="gemini-2.5-flash-lite")
    assert (err.code, err.retryable) == (code, retryable)


def _quota(quota_id, delay=None):
    details = [{"@type": "type.googleapis.com/google.rpc.QuotaFailure",
                "violations": [{"quotaId": quota_id}]}]
    if delay:
        details.append({"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": delay})
    return api_error(429, "Quota exceeded", "RESOURCE_EXHAUSTED", details)


def test_429_per_day_is_quota_exhausted():
    err = map_exception(_quota("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "40s"), purpose="text")
    assert err.code == "QUOTA_EXHAUSTED" and not err.retryable


def test_429_retry_delay_threshold():
    assert map_exception(_quota("GenerateRequestsPerMinute", "5s"), purpose="text").retryable
    assert not map_exception(_quota("GenerateRequestsPerMinute", "60s"), purpose="text").retryable


def test_retry_once_per_cycle():
    models = FakeModels(gen=[api_error(503, "x"), response(), api_error(503, "y")])
    runner, _, clock = make_runner(models)
    runner.generate("a", purpose="text", config=SimpleNamespace())
    assert models.gen_calls == 2 and clock.t == 5.0
    with pytest.raises(GeminiError) as exc:  # a segunda falha retentável não repete
        runner.generate("b", purpose="text", config=SimpleNamespace())
    assert exc.value.code == "SERVER_ERROR" and models.gen_calls == 3


def test_retry_waits_retry_delay():
    models = FakeModels(gen=[_quota("PerMinute", "7s"), response()])
    runner, _, clock = make_runner(models)
    runner.generate("a", purpose="text", config=SimpleNamespace())
    assert clock.t == 7.0


def test_budget_blocks_fourth_generation():
    runner, client, _ = make_runner()
    for _ in range(3):
        runner.generate("a", purpose="text", config=SimpleNamespace())
    with pytest.raises(GeminiError) as exc:
        runner.generate("a", purpose="text", config=SimpleNamespace())
    assert exc.value.code == "BUDGET_EXCEEDED" and client.models.gen_calls == 3


def test_generate_records_usage_and_blocks():
    runner, _, _ = make_runner(FakeModels(gen=[response(), response(finish="SAFETY"), response(text="")]))
    _, call = runner.generate("a", purpose="text", config=SimpleNamespace())
    assert call.prompt_tokens == 10 and call.prompt_tokens_by_modality == {"TEXT": 10}
    assert call.traffic_type == "ON_DEMAND" and call.finish_reason == "STOP" and call.model_version
    with pytest.raises(GeminiError, match="BLOCKED"):
        runner.generate("a", purpose="text", config=SimpleNamespace())
    with pytest.raises(GeminiError, match="EMPTY_RESPONSE"):
        runner.generate("a", purpose="text", config=SimpleNamespace())


def test_max_tokens_is_not_exception():
    runner, _, _ = make_runner(FakeModels(gen=[response(finish="MAX_TOKENS")]))
    _, call = runner.generate("a", purpose="text", config=SimpleNamespace())
    assert call.finish_reason == "MAX_TOKENS"


def test_tools_forbidden():
    runner, _, _ = make_runner()
    with pytest.raises(AssertionError):
        runner.generate("a", purpose="text", config=SimpleNamespace(tools=[object()]))


# ------------------------------------------------------------------ modelos

def _m(name, actions=("generateContent",)):
    return SimpleNamespace(name=f"models/{name}", supported_actions=list(actions))


def test_model_base():
    assert _model_base("models/gemini-3.1-flash-lite-preview-06-2026") == "gemini-3.1-flash-lite"
    assert _model_base("gemini-2.5-flash-lite-001") == "gemini-2.5-flash-lite"


def test_switch_model_once():
    listed = [_m("gemini-2.5-flash-lite"), _m("gemini-3.5-flash-lite"), _m("gemini-3.1-flash-lite"),
              _m("gemini-3.5-flash-lite-tts"), _m("gemini-3.5-flash"), _m("gemini-9.0-flash-lite"),
              _m("gemini-3.1-flash-lite-preview", actions=("embedContent",))]
    runner, _, _ = make_runner(FakeModels(listed=listed))
    reason = GeminiError("MODEL_UNAVAILABLE", detail="restrito")
    sel = runner.switch_model(reason)
    assert sel.used == "gemini-3.5-flash-lite" and sel.switched and "MODEL_UNAVAILABLE" in sel.switch_reason
    assert set(sel.candidates) <= {f for f in sel.candidates if _model_base(f) in FREE_VIDEO_FLASH_LITE}
    assert sel.max_video_seconds == 2666.7
    with pytest.raises(GeminiError) as exc:
        runner.switch_model(GeminiError("MODEL_UNAVAILABLE", detail="de novo"))
    assert exc.value.detail == "de novo"


def test_no_free_model():
    runner, _, _ = make_runner(FakeModels(listed=[_m("gemini-2.5-flash-lite"), _m("gemini-3.5-pro")]))
    with pytest.raises(GeminiError) as exc:
        runner.switch_model(GeminiError("MODEL_UNAVAILABLE"))
    assert exc.value.code == "NO_FREE_MODEL"


# ------------------------------------------------------------------ arquivo remoto

def test_file_cycle_active_and_deleted(tmp_path):
    runner, client, _ = make_runner()
    remote = RemoteFile()
    with runner.remote_video(tmp_path / "v.mp4", remote) as f:
        assert f.state.value == "ACTIVE"
    assert [s["state"] for s in remote.states] == ["PROCESSING", "PROCESSING", "ACTIVE"]
    assert remote.final_state == "ACTIVE" and remote.processing_seconds == 2.0
    assert remote.upload_seconds is not None and remote.display_name.startswith("poc005-")
    assert remote.deleted is True and client.files.deleted == ["files/abc"]
    assert runner.generations == 0


def test_file_failed_still_deleted(tmp_path):
    runner, client, _ = make_runner(files=FakeFiles(states=("PROCESSING", "FAILED")))
    remote = RemoteFile()
    with pytest.raises(GeminiError, match="FILE_PROCESSING_FAILED"):
        with runner.remote_video(tmp_path / "v.mp4", remote):
            pass
    assert remote.final_state == "FAILED" and remote.deleted is True


def test_file_timeout_no_infinite_loop(tmp_path):
    runner, client, clock = make_runner(files=FakeFiles(states=("PROCESSING",)), GEMINI_TIMEOUT_SECONDS=10)
    remote = RemoteFile()
    with pytest.raises(GeminiError, match="FILE_PROCESSING_TIMEOUT"):
        with runner.remote_video(tmp_path / "v.mp4", remote):
            pass
    assert clock.t == 10 and remote.final_state == "PROCESSING (timeout)" and client.files.deleted


def test_delete_error_is_recorded_not_raised(tmp_path):
    runner, _, _ = make_runner(files=FakeFiles(delete_exc=api_error(500, "boom")),
                               GEMINI_MAX_RETRIES=0)
    remote = RemoteFile()
    with runner.remote_video(tmp_path / "v.mp4", remote):
        pass
    assert remote.deleted is False and remote.delete_error.startswith("FILE_DELETE_FAILED")


def test_upload_failure_no_delete(tmp_path):
    runner, client, _ = make_runner(files=FakeFiles(upload_exc=api_error(400, "bad upload")))
    remote = RemoteFile()
    with pytest.raises(GeminiError) as exc:
        with runner.remote_video(tmp_path / "v.mp4", remote):
            pass
    assert exc.value.code == "UPLOAD_FAILED" and client.files.deleted == [] and remote.deleted is None
