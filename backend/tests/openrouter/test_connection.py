"""POC 004 — Etapa 1: conectividade com o OpenRouter (manual, usa rede e cota).

Rodar em backend/:  pytest tests/openrouter -m openrouter -k connection -s
"""

from datetime import datetime

import pytest

from tests.openrouter.client import OpenRouterClient, PocError, content_of
from tests.openrouter.report import fmt, generate, say, write_json
from tests.openrouter.settings import load_settings

pytestmark = pytest.mark.openrouter

TEXT_PROMPT = ("Responda em português do Brasil confirmando que a integração com o OpenRouter está funcionando "
               "e explique brevemente sua capacidade de interpretação visual.")


def test_connection():
    settings = load_settings()
    result = {"ok": False, "executed_at": datetime.now().astimezone().isoformat(timespec="seconds"),
              "requested_model": settings.OPENROUTER_MODEL, "key": None, "model": None, "text_test": None,
              "calls": [], "error": None}
    client = None
    say("\n=== POC OpenRouter — Etapa 1: conectividade ===")
    try:
        client = OpenRouterClient(settings)
        result["key"] = client.get_key()
        say(f"Chave válida · free tier: {fmt(result['key'].get('is_free_tier'))} · "
              f"limite: {fmt(result['key'].get('limit'))} · uso: {fmt(result['key'].get('usage'))}")
        result["model"] = client.get_model_info()
        modalities = result["model"]["input_modalities"]
        say(f"Modelo {settings.OPENROUTER_MODEL}: disponível, gratuito · provedor {result['model']['provider']} · "
              f"modalidades: {', '.join(modalities)}")
        if not {"image", "video"} & set(modalities):
            raise PocError("MODEL_NO_VISUAL_INPUT", detail=f"modalidades: {modalities}")

        body, call = client.chat([{"role": "user", "content": TEXT_PROMPT}], purpose="text", max_tokens=512)
        text = content_of(body).strip()
        result["text_test"] = {"response": text, "used_model": call.used_model,
                               "elapsed_seconds": call.elapsed_seconds, "prompt_tokens": call.prompt_tokens,
                               "completion_tokens": call.completion_tokens, "cost": call.cost}
        result["ok"] = True
        say(f"\nResposta ({fmt(call.elapsed_seconds, ' s')}):\n{text}\n")
        say(f"Modelo solicitado: {settings.OPENROUTER_MODEL} · usado: {fmt(call.used_model)}")
        say(f"Tokens entrada/saída: {fmt(call.prompt_tokens)} / {fmt(call.completion_tokens)} · "
              f"custo: {fmt(call.cost)}")
    except PocError as error:
        result["error"] = error.to_dict()
        say(f"\nERRO: {error}")
    finally:
        if client is not None:
            result["calls"] = [c.to_dict() for c in client.calls]
            client.close()
        path = write_json("connection.json", result, secret=settings.api_key)
        say(f"Resultado gravado em {path}")
        say(f"Relatório: {generate()}")

    if not result["ok"]:
        pytest.fail(f"Conectividade falhou: [{result['error']['code']}] {result['error']['message']}"
                    + (f" — {result['error']['detail']}" if result["error"].get("detail") else ""))
