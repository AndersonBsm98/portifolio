"""Unit tests do cliente OpenRouter da POC — sem rede (httpx.MockTransport)."""

import httpx
import pytest

from tests.openrouter.client import GENERATION_BUDGET, OpenRouterClient, PocError
from tests.openrouter.report import assert_no_secret
from tests.openrouter.settings import PocSettings

KEY = "sk-or-v1-test-0123456789abcdef"
MODEL = "google/gemma-4-26b-a4b-it:free"


def make_settings(**overrides) -> PocSettings:
    values = {"OPENROUTER_API_KEY": KEY, "OPENROUTER_MODEL": MODEL, "OPENROUTER_MAX_RETRIES": 1}
    values.update(overrides)
    return PocSettings(_env_file=None, **values)


def make_client(handler, **overrides) -> OpenRouterClient:
    return OpenRouterClient(make_settings(**overrides), transport=httpx.MockTransport(handler), sleep=lambda s: None)


def ok_completion(**extra):
    body = {"id": "gen-1", "model": MODEL, "choices": [{"message": {"content": "Olá"}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 5, "cost": 0}}
    body.update(extra)
    return httpx.Response(200, json=body)


def chat(client):
    return client.chat([{"role": "user", "content": "oi"}], purpose="text", max_tokens=10)


def test_missing_key_raises_before_any_request():
    calls = []
    with pytest.raises(PocError) as exc:
        OpenRouterClient(make_settings(OPENROUTER_API_KEY=""),
                         transport=httpx.MockTransport(lambda r: calls.append(r)))
    assert exc.value.code == "KEY_MISSING"
    assert calls == []


def test_model_without_free_suffix_is_refused():
    with pytest.raises(PocError) as exc:
        make_client(lambda r: ok_completion(), OPENROUTER_MODEL="google/gemma-4-26b-a4b-it")
    assert exc.value.code == "MODEL_NOT_FREE"


@pytest.mark.parametrize("status,code", [(401, "KEY_INVALID"), (402, "CREDITS_REQUIRED"),
                                         (404, "MODEL_UNAVAILABLE"), (429, "RATE_LIMITED")])
def test_status_mapping(status, code):
    client = make_client(lambda r: httpx.Response(status, json={"error": {"message": "x"}}))
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == code
    assert len(client.calls) == 1  # nenhum desses é repetido


def test_timeout_is_mapped_and_retried_once():
    def handler(request):
        raise httpx.ReadTimeout("lento", request=request)
    client = make_client(handler)
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == "TIMEOUT"
    assert [c.attempt for c in client.calls] == [1, 2]


def test_server_error_retried_only_once_per_cycle():
    client = make_client(lambda r: httpx.Response(503, json={"error": {"message": "down"}}))
    with pytest.raises(PocError):
        chat(client)
    with pytest.raises(PocError):
        chat(client)
    assert len(client.calls) == 3  # 2 na primeira chamada + 1 na segunda (retentativa já usada)


def test_bad_request_on_video_is_not_retried():
    client = make_client(lambda r: httpx.Response(400, json={"error": {"message": "video not supported"}}))
    with pytest.raises(PocError) as exc:
        client.chat([], purpose="video", max_tokens=10)
    assert exc.value.code == "VIDEO_REJECTED"
    assert len(client.calls) == 1


def test_rate_limit_with_short_retry_after_is_retried():
    responses = iter([httpx.Response(429, headers={"Retry-After": "2"}, json={}), ok_completion()])
    client = make_client(lambda r: next(responses))
    body, call = chat(client)
    assert call.attempt == 2


def test_generation_budget_blocks_sixth_call():
    client = make_client(lambda r: ok_completion())
    for _ in range(GENERATION_BUDGET):
        chat(client)
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == "RATE_LIMITED"
    assert len(client.calls) == GENERATION_BUDGET


def test_paid_cost_or_other_model_is_refused():
    client = make_client(lambda r: ok_completion(usage={"prompt_tokens": 1, "completion_tokens": 1, "cost": 0.01}))
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == "MODEL_NOT_FREE"
    client = make_client(lambda r: ok_completion(model="openai/gpt-x"))
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == "MODEL_NOT_FREE"


def test_base_model_id_without_free_suffix_is_accepted():
    client = make_client(lambda r: ok_completion(model="google/gemma-4-26b-a4b-it"))
    _, call = chat(client)
    assert call.used_model == "google/gemma-4-26b-a4b-it"
    assert call.prompt_tokens == 10 and call.cost == 0


def test_empty_content_is_error():
    client = make_client(lambda r: ok_completion(choices=[{"message": {"content": "  "}, "finish_reason": "stop"}]))
    with pytest.raises(PocError) as exc:
        chat(client)
    assert exc.value.code == "EMPTY_RESPONSE"


def test_request_never_sends_fallback_fields_and_key_only_in_header():
    seen = {}

    def handler(request):
        seen["body"] = request.content.decode()
        seen["auth"] = request.headers["authorization"]
        return ok_completion()
    chat(make_client(handler))
    assert '"models"' not in seen["body"] and '"route"' not in seen["body"] and '"provider"' not in seen["body"]
    assert KEY not in seen["body"]
    assert seen["auth"] == f"Bearer {KEY}"


def test_model_info_rejects_paid_pricing_and_empty_endpoints():
    def paid(request):
        return httpx.Response(200, json={"data": {"architecture": {"input_modalities": ["text"]},
                                                  "endpoints": [{"pricing": {"prompt": "0.1", "completion": "0"},
                                                                 "status": 0}]}})
    with pytest.raises(PocError) as exc:
        make_client(paid).get_model_info()
    assert exc.value.code == "MODEL_NOT_FREE"
    empty = make_client(lambda r: httpx.Response(200, json={"data": {"endpoints": []}}))
    with pytest.raises(PocError) as exc:
        empty.get_model_info()
    assert exc.value.code == "MODEL_UNAVAILABLE"


def test_key_info_never_returns_label():
    client = make_client(lambda r: httpx.Response(200, json={"data": {"label": "sk-or-v1-0123…", "usage": 0,
                                                                      "is_free_tier": True, "limit": None}}))
    info = client.get_key()
    assert "label" not in info and info["is_free_tier"] is True


def test_secret_guard_and_repr():
    with pytest.raises(RuntimeError):
        assert_no_secret(f"x {KEY} y", KEY)
    assert_no_secret("sem chave", KEY)
    assert KEY not in repr(make_settings())
