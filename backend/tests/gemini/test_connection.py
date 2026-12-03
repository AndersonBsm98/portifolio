"""Etapa 1 da POC 005: chave, gratuidade declarada, modelo (com troca única) e teste de texto.

Rodar (em backend/):  .\\.venv\\Scripts\\python -m pytest tests/gemini -m gemini -k connection -s
"""

from datetime import datetime, timezone

import pytest

from tests.gemini import report
from tests.gemini.client import GeminiError, GeminiRunner, ModelSelection
from tests.gemini.report import COST_UNAVAILABLE, say
from tests.gemini.settings import load_settings

pytestmark = pytest.mark.gemini

TEXT_PROMPT = ("Responda em português do Brasil confirmando o recebimento desta solicitação e explique brevemente "
               "sua capacidade de interpretação de vídeos.")
SWITCH_ON = {"MODEL_UNAVAILABLE", "BILLING_REQUIRED"}


def _text_config():
    from google.genai import types
    return types.GenerateContentConfig(temperature=0.2, max_output_tokens=512)


def test_connection():
    settings = load_settings()
    result = {"ok": False, "executed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "free_tier": {"declared_by_owner": settings.GEMINI_FREE_TIER_CONFIRMED,
                            "declared_in": "GEMINI_FREE_TIER_CONFIRMED", "detected_by_api": False,
                            "cost": COST_UNAVAILABLE},
              "model": ModelSelection(requested=settings.GEMINI_MODEL, used=settings.GEMINI_MODEL).to_dict(),
              "text_test": None, "calls": [], "error": None}
    runner = None
    try:
        if not settings.GEMINI_FREE_TIER_CONFIRMED:
            raise GeminiError("FREE_TIER_NOT_CONFIRMED")
        runner = GeminiRunner(settings)
        try:
            runner.get_model()
        except GeminiError as exc:
            if exc.code not in SWITCH_ON:
                raise
            say(f"Modelo {settings.GEMINI_MODEL} indisponível ({exc.code}); tentando a troca única...")
            runner.switch_model(exc)

        try:
            response, call = runner.generate(TEXT_PROMPT, purpose="text", config=_text_config())
        except GeminiError as exc:
            model_denied = exc.code == "PERMISSION_DENIED" and runner.selection.used in (exc.detail or "")
            if runner.selection.switched or not (exc.code in SWITCH_ON or model_denied):
                raise
            say(f"Geração recusada para {runner.selection.used} ({exc.code}); tentando a troca única...")
            runner.switch_model(exc)
            response, call = runner.generate(TEXT_PROMPT, purpose="text", config=_text_config())

        result["text_test"] = {"response": response.text, "model_version": call.model_version,
                               "elapsed_seconds": call.elapsed_seconds, "prompt_tokens": call.prompt_tokens,
                               "output_tokens": call.output_tokens, "total_tokens": call.total_tokens,
                               "finish_reason": call.finish_reason}
        result["ok"] = True
        sel = runner.selection
        say("=== Etapa 1 — conectividade com o Gemini ===")
        say(f"Modelo solicitado: {sel.requested} | usado: {sel.used}" + (" (TROCA AUTOMÁTICA)" if sel.switched else ""))
        if sel.switched:
            say(f"Motivo da troca: {sel.switch_reason}")
        say(f"model_version: {call.model_version} | tempo: {call.elapsed_seconds} s")
        say(f"Tokens: entrada {call.prompt_tokens}, saída {call.output_tokens}, raciocínio {call.thoughts_tokens}, "
            f"total {call.total_tokens} | custo: {COST_UNAVAILABLE}")
        say("Resposta:")
        say(response.text)
        say("Aviso: a resposta de texto NÃO prova que o modelo entende vídeo (isso é avaliado na etapa 2).")
    except GeminiError as exc:
        result["error"] = exc.to_dict()
    finally:
        if runner is not None:
            result["model"] = runner.selection.to_dict()
            result["calls"] = [c.to_dict() for c in runner.calls]
        report.write_json("connection.json", result)
        say(f"Relatório: {report.generate()}")

    if result["error"]:
        err = result["error"]
        pytest.fail(f"[{err['code']}] {err['message']}" + (f" ({err['detail']})" if err.get("detail") else ""),
                    pytrace=False)
