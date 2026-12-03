"""Etapas 2 e 3 da POC 005: vídeo real pela Files API, narração estruturada, validação e exclusão remota.

Rodar (em backend/):  .\\.venv\\Scripts\\python -m pytest tests/gemini -m gemini -k narration -s
Pré-requisito: etapa 1 com ok: true (results/connection.json).
"""

import time
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from tests.gemini import report
from tests.gemini.checks import NARRATION_SCHEMA, enrich_segments, extract_json, format_instruction, validate_all
from tests.gemini.client import GeminiError, GeminiRunner, RemoteFile
from tests.gemini.report import COST_UNAVAILABLE, say
from tests.gemini.settings import load_settings, results_dir
from tests.openrouter.client import PocError
from tests.openrouter.media import inspect_video

pytestmark = pytest.mark.gemini


def _narration_config(settings):
    from google.genai import types
    kwargs = {"temperature": 0.2, "max_output_tokens": settings.GEMINI_MAX_OUTPUT_TOKENS}
    if settings.GEMINI_STRUCTURED_OUTPUT:
        kwargs |= {"response_mime_type": "application/json", "response_json_schema": NARRATION_SCHEMA}
    return types.GenerateContentConfig(**kwargs)


def test_video_narration():
    connection = report.read_json("connection.json")
    if not (connection or {}).get("ok"):
        pytest.skip("Rode antes a etapa 1: pytest tests/gemini -m gemini -k connection -s")
    (results_dir() / "narracao.json").unlink(missing_ok=True)

    settings = load_settings()
    t0 = time.perf_counter()
    raw = {"executed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "strategy": "video_direct",
           "model": connection.get("model"), "video": None, "remote_file": None, "responses": [], "calls": [],
           "findings": [], "error": None, "original_untouched": None,
           "timings": {"upload_seconds": None, "processing_seconds": None, "generation_seconds": None,
                       "total_seconds": None}}
    narracao = None
    runner = None
    remote = RemoteFile()
    video_path = Path(settings.GEMINI_VIDEO_PATH)
    before = None
    validation_failed = False
    try:
        if not settings.GEMINI_FREE_TIER_CONFIRMED:
            raise GeminiError("FREE_TIER_NOT_CONFIRMED")
        try:
            info = inspect_video(SimpleNamespace(OPENROUTER_VIDEO_PATH=video_path, FFPROBE_BIN=settings.FFPROBE_BIN,
                                                 OPENROUTER_MAX_VIDEO_SECONDS=10 ** 6))
        except PocError as exc:
            raise GeminiError(exc.code if exc.code.startswith("VIDEO_") else "VIDEO_FORMAT",
                              detail=getattr(exc, "detail", None)) from None
        raw["video"] = info.to_dict()
        if info.size_bytes > settings.GEMINI_MAX_VIDEO_MB * 1024 * 1024:
            raise GeminiError("VIDEO_TOO_LARGE", detail=f"{info.size_bytes / 1_048_576:.1f} MB")

        runner = GeminiRunner(settings)
        used = (connection.get("model") or {}).get("used") or settings.GEMINI_MODEL
        runner.selection.used = used
        runner.selection.switched = bool((connection.get("model") or {}).get("switched"))
        runner.selection.switch_reason = (connection.get("model") or {}).get("switch_reason")
        runner.get_model(used)
        raw["model"] = runner.selection.to_dict()
        limit = runner.selection.max_video_seconds
        if limit and info.duration_seconds > limit:
            raw["findings"].append("Estratégia alternativa (trechos menores) necessária e não executada.")
            raise GeminiError("VIDEO_TOO_LONG", detail=f"{info.duration_seconds:.1f} s > {limit:g} s")

        if not settings.GEMINI_VIDEO_UPLOAD_AUTHORIZED:
            raise GeminiError("UPLOAD_NOT_AUTHORIZED")

        stat = video_path.stat()
        before = (stat.st_mtime_ns, stat.st_size)
        prompt = Path(settings.GEMINI_PROMPT_PATH).read_text(encoding="utf-8").strip()
        say(f"Enviando {video_path.name} ({info.size_bytes} bytes, {info.duration_seconds} s) para a Files API...")
        with runner.remote_video(video_path, remote) as active_file:
            info.audio_sent = bool(info.has_audio)
            raw["video"] = info.to_dict()
            say(f"Arquivo {remote.name} ACTIVE após {remote.processing_seconds} s; gerando a narração com {used}...")
            response, call = runner.generate([active_file, prompt, format_instruction(info.duration_seconds)],
                                             purpose="narration", config=_narration_config(settings))
        raw["responses"].append({"purpose": "narration", "elapsed_seconds": call.elapsed_seconds,
                                 "body": response.model_dump(mode="json", exclude_none=True,
                                                             exclude={"sdk_http_response"})})
        raw["timings"]["generation_seconds"] = call.elapsed_seconds

        parsed, mode = extract_json(response.text)
        validation = validate_all(parsed, info.duration_seconds, call.finish_reason, json_ok=parsed is not None)
        narracao = {"source": {"model_used": used, "model_version": call.model_version,
                               "finish_reason": call.finish_reason, "strategy": "video_direct",
                               "remote_file": remote.name, "executed_at": raw["executed_at"]},
                    "extraction": mode, "narration": parsed, "segments_enriched": enrich_segments(parsed),
                    "validation": validation}
        validation_failed = validation["status"] != "passed"
        if parsed is None:
            raw["error"] = GeminiError("INVALID_JSON").to_dict()
        elif call.finish_reason == "MAX_TOKENS":
            raw["error"] = GeminiError("TRUNCATED").to_dict()
        elif validation_failed:
            bad = [c["rule"] for c in validation["checks"] if not c["passed"] and c["severity"] == "blocking"]
            raw["error"] = GeminiError("TIMESTAMPS_INCONSISTENT" if set(bad) & {
                "timestamp_format", "start_before_end", "chronological", "no_overlap", "within_duration"}
                else "VALIDATION_FAILED", detail=", ".join(bad)).to_dict()
    except GeminiError as exc:
        raw["error"] = exc.to_dict()
    finally:
        raw["remote_file"] = remote.to_dict() if (remote.name or remote.display_name) else None
        raw["timings"]["upload_seconds"] = remote.upload_seconds
        raw["timings"]["processing_seconds"] = remote.processing_seconds
        raw["timings"]["total_seconds"] = round(time.perf_counter() - t0, 3)
        if runner is not None:
            raw["calls"] = [c.to_dict() for c in runner.calls]
        if before is not None:
            stat = video_path.stat()
            raw["original_untouched"] = (stat.st_mtime_ns, stat.st_size) == before
        report.write_json("raw_response.json", raw)
        if narracao is not None:
            report.write_json("narracao.json", narracao)
        report.ensure_human_template()
        say(f"Relatório: {report.generate()}")

    _print_summary(raw, narracao)
    assert raw["original_untouched"] in (None, True), "o vídeo original foi modificado"
    if raw["error"]:
        err = raw["error"]
        pytest.fail(f"[{err['code']}] {err['message']}" + (f" ({err['detail']})" if err.get("detail") else ""),
                    pytrace=False)


def _print_summary(raw: dict, narracao: dict | None) -> None:
    say("=== Etapas 2 e 3 — vídeo e narração ===")
    video, remote, t = raw.get("video") or {}, raw.get("remote_file") or {}, raw["timings"]
    say(f"Vídeo: {video.get('path')} | {video.get('duration_seconds')} s | áudio enviado: {video.get('audio_sent')}")
    say(f"Modelo: {(raw.get('model') or {}).get('used')} | estratégia: {raw['strategy']}")
    say("Estados do arquivo: " + " -> ".join(f"{s['state']}@{s['at_seconds']}s" for s in remote.get("states") or [])
        + f" | excluído: {remote.get('deleted')}")
    say(f"Tempos (s): upload {t['upload_seconds']}, processamento {t['processing_seconds']}, geração "
        f"{t['generation_seconds']}, total {t['total_seconds']} | custo: {COST_UNAVAILABLE}")
    for call in raw.get("calls") or []:
        if call.get("kind") == "generation":
            say(f"Tokens: entrada {call.get('prompt_tokens')} {call.get('prompt_tokens_by_modality')}, saída "
                f"{call.get('output_tokens')}, raciocínio {call.get('thoughts_tokens')}, total {call.get('total_tokens')}"
                f" | finish {call.get('finish_reason')}")
    if narracao:
        say(f"Validação: {narracao['validation']['status']} (extração {narracao['extraction']})")
        for c in narracao["validation"]["checks"]:
            say(f"  [{'ok' if c['passed'] else ('aviso' if c['severity'] == 'warning' else 'FALHA')}] "
                f"{c['rule']}: {c['message']}")
        for s in narracao["segments_enriched"]:
            say(f"  {s['start']}-{s['end']} ({s['words_per_second']}/s): {s['text']}")
    if raw.get("error"):
        say(f"Erro: {raw['error']['code']} — {raw['error']['message']} {raw['error'].get('detail') or ''}")
