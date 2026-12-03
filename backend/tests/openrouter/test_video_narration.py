"""POC 004 — Etapas 2 e 3: interpretação do vídeo real e narração segmentada (manual, usa rede e cota).

Rodar em backend/ (depois da etapa 1):  pytest tests/openrouter -m openrouter -k narration -s
"""

import tempfile
import time
from datetime import datetime
from pathlib import Path

import pytest

from tests.openrouter.client import OpenRouterClient, PocError, content_of
from tests.openrouter.media import (check_direct_limits, extract_frames, frame_parts, inspect_video,
                                    video_part)
from tests.openrouter.narration import build_messages, enrich_segments, extract_json, validate
from tests.openrouter.report import ensure_human_template, fmt, generate, read_json, say, write_json
from tests.openrouter.settings import load_settings, results_dir

pytestmark = pytest.mark.openrouter

FALLBACK_TO_FRAMES = {"VIDEO_REJECTED", "VIDEO_TOO_LARGE", "VIDEO_TOO_LONG"}
GENERATION_PARAMS = {"max_tokens": 4096, "response_format": {"type": "json_object"}}


def _response_record(purpose, call, body):
    return {"purpose": purpose, "attempt": call.attempt if call else None,
            "http_status": call.http_status if call else None,
            "elapsed_seconds": call.elapsed_seconds if call else None, "body": body}


def test_video_narration():
    connection = read_json("connection.json")
    if not connection or not connection.get("ok"):
        pytest.skip("Rode antes a etapa 1: pytest tests/openrouter -m openrouter -k connection -s")

    settings = load_settings()
    (results_dir() / "narracao.json").unlink(missing_ok=True)  # evita relatório com narração de execução anterior
    started = time.perf_counter()
    raw = {"executed_at": datetime.now().astimezone().isoformat(timespec="seconds"), "strategy": None,
           "video": None, "frames": None, "responses": [], "calls": [], "findings": [], "error": None,
           "total_elapsed_seconds": None}
    narracao = None
    client = None
    say("\n=== POC OpenRouter — Etapas 2 e 3: vídeo e narração ===")
    try:
        info = inspect_video(settings)
        raw["video"] = info.to_dict()
        say(f"Vídeo: {info.path}\n  {info.duration_seconds} s · {info.size_bytes / 1_048_576:.2f} MB · "
            f"{info.width}x{info.height} · {info.codec} · áudio: {'sim' if info.has_audio else 'não'}")
        prompt = Path(settings.OPENROUTER_PROMPT_PATH).read_text(encoding="utf-8")

        client = OpenRouterClient(settings)
        model = client.get_model_info()
        modalities = set(model["input_modalities"])
        if not {"image", "video"} & modalities:
            raise PocError("MODEL_NO_VISUAL_INPUT", detail=f"modalidades: {sorted(modalities)}")

        strategy = settings.OPENROUTER_STRATEGY
        if strategy == "auto":
            strategy = "video" if "video" in modalities else "frames"
        body = call = None

        if strategy == "video":
            raw["strategy"] = "video"
            try:
                check_direct_limits(info, settings)
                info.audio_sent = bool(info.has_audio)
                raw["video"] = info.to_dict()
                say("Estratégia A: envio direto do vídeo (data URL base64)...")
                messages = build_messages(prompt, [video_part(info)], info.duration_seconds, frames=False)
                body, call = client.chat(messages, purpose="video", **GENERATION_PARAMS)
                raw["responses"].append(_response_record("video", call, body))
            except PocError as error:
                if error.code not in FALLBACK_TO_FRAMES or settings.OPENROUTER_STRATEGY != "auto":
                    raise
                info.audio_sent = False
                raw["video"] = info.to_dict()
                raw["findings"].append(f"Estratégia A não utilizável: [{error.code}] {error.message}"
                                       + (f" — {error.detail}" if error.detail else ""))
                say(f"Estratégia A não utilizável ({error.code}); seguindo para a estratégia B.")
                strategy = "frames"

        if strategy == "frames":
            raw["strategy"] = "frames"
            with tempfile.TemporaryDirectory(prefix="poc_frames_") as tmp:
                frames = extract_frames(info, settings, Path(tmp))
                kept = [f for f in frames if f.kept]
                raw["frames"] = {"candidates": len(frames), "kept": len(kept),
                                 "discarded": len(frames) - len(kept), "items": [f.to_dict() for f in frames]}
                say(f"Estratégia B: {len(kept)} frames enviados ({len(frames) - len(kept)} descartados por "
                    f"semelhança) em {', '.join(f.timestamp_label for f in kept)}")
                messages = build_messages(prompt, frame_parts(frames), info.duration_seconds, frames=True)
                body, call = client.chat(messages, purpose="frames", **GENERATION_PARAMS)
                raw["responses"].append(_response_record("frames", call, body))

        content = content_of(body)
        narration, extraction = extract_json(content)
        validation = validate(narration, info.duration_seconds, json_ok=narration is not None)
        narracao = {
            "source": {"video_path": info.path, "duration_seconds": info.duration_seconds,
                       "strategy": raw["strategy"], "frames_sent": (raw["frames"] or {}).get("kept")},
            "extraction": extraction, "narration": narration, "segments_enriched": enrich_segments(narration),
            "validation": validation,
        }
        if extraction == "failed":
            raw["error"] = PocError("INVALID_JSON").to_dict()
        elif validation["status"] == "failed":
            bad = [c["rule"] for c in validation["checks"] if not c["passed"] and c["severity"] == "blocking"]
            if {"timestamp_format", "start_before_end", "chronological", "no_overlap", "within_duration"} & set(bad):
                raw["error"] = PocError("TIMESTAMPS_INCONSISTENT", detail=", ".join(bad)).to_dict()

        say(f"\nResposta: {fmt(call.elapsed_seconds, ' s')} · modelo {fmt(call.used_model)} · tokens "
            f"{fmt(call.prompt_tokens)}/{fmt(call.completion_tokens)} · custo {fmt(call.cost)} · "
            f"finish_reason {fmt(call.finish_reason)} · extração do JSON: {extraction}")
        say(f"Validação automática: {validation['status'].upper()}")
        for check in validation["checks"]:
            mark = "ok " if check["passed"] else ("ERRO" if check["severity"] == "blocking" else "aviso")
            say(f"  [{mark}] {check['rule']}: {check['message']}")
        say("\nNarração:")
        for segment in narracao["segments_enriched"]:
            say(f"  {segment['start']}–{segment['end']} ({fmt(segment['words_per_second'])} pal/s) "
                f"{segment['text']}")
    except PocError as error:
        raw["error"] = error.to_dict()
        say(f"\nERRO: {error}")
    finally:
        raw["total_elapsed_seconds"] = round(time.perf_counter() - started, 3)
        if client is not None:
            raw["calls"] = [c.to_dict() for c in client.calls]
            client.close()
        secret = settings.api_key
        write_json("raw_response.json", raw, secret=secret)
        if narracao is not None:
            write_json("narracao.json", narracao, secret=secret)
        ensure_human_template()
        say(f"\nResultados em {generate().parent}")

    if raw["error"]:
        pytest.fail(f"[{raw['error']['code']}] {raw['error']['message']}"
                    + (f" — {raw['error']['detail']}" if raw["error"].get("detail") else ""))
    if narracao["validation"]["status"] != "passed":
        pytest.fail("A narração reprovou na validação automática (ver relatorio.md, seção 5).")
