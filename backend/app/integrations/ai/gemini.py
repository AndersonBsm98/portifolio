"""Cliente e narrador do Google Gemini (feature 006).

Promovido de `tests/gemini/client.py` (POC 005), mantendo a classificação de erros, o ciclo do arquivo
remoto (upload → ACTIVE → exclusão) e a troca única de modelo gratuito. Mudanças em relação à POC:
- lê a configuração do app (`Settings`);
- sem orçamento de gerações e sem relatório (o limite diário fica no JobRunner);
- no máximo UMA nova tentativa, só para CONNECTION_FAILED e SERVER_ERROR (research R11);
- a troca de modelo usa a ordem da lista de permissão, sem listar modelos;
- `scrub()` remove a chave e padrões `AIza…` de qualquer texto que vá para log.
"""

from __future__ import annotations

import logging
import re
import time
import uuid
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC
from pathlib import Path
from typing import Any

import httpx

from app.core.config import FREE_VIDEO_FLASH_LITE
from app.integrations.ai import narration, prompts
from app.integrations.ai.base import (
    NarrationFailed,
    NarrationResult,
    Narrator,
    NarratorNotConfigured,
    ProjectContext,
)

BLOCK_FINISH_REASONS = {"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"}
RETRYABLE_HTTP = {500, 503, 504}
RETRY_CODES = {"CONNECTION_FAILED", "SERVER_ERROR"}
MAX_RETRY_DELAY_S = 30.0
DEFAULT_RETRY_WAIT_S = 5.0
MAX_OUTPUT_TOKENS = 32768  # inclui o raciocínio e as cenas
# Ajustes de percepção (feature 008): só no modelo em que foram conferidos na documentação.
TUNED_MODEL = "gemini-3.5-flash-lite"
HIGH_DETAIL_MAX_SECONDS = 300.0

logger = logging.getLogger("nocturne.gemini")

_KEY_PATTERN = re.compile(r"AIza[0-9A-Za-z_\-]{20,}")


def scrub(text: str | None, secret: str | None = None) -> str:
    """Remove a chave (se informada) e qualquer padrão de chave do Google de um texto."""
    value = str(text or "")
    if secret:
        value = value.replace(secret, "[REDACTED]")
    return _KEY_PATTERN.sub("[REDACTED]", value)


class GeminiError(Exception):
    def __init__(self, code: str, *, retryable: bool = False, detail: str | None = None,
                 retry_after: float | None = None):
        self.code = code
        self.retryable = retryable
        self.detail = scrub(detail) if detail else None
        self.retry_after = retry_after
        super().__init__(f"[{code}]" + (f" {self.detail}" if self.detail else ""))


@dataclass
class RemoteFile:
    name: str | None = None
    final_state: str | None = None
    deleted: bool | None = None
    delete_error: str | None = None
    states: list[str] = field(default_factory=list)


# ------------------------------------------------------------------ erros

def _error_body(exc) -> dict:
    details = getattr(exc, "details", None)
    if isinstance(details, list) and len(details) == 1:
        details = details[0]
    if isinstance(details, dict) and isinstance(details.get("error"), dict):
        return details["error"]
    return details if isinstance(details, dict) else {}


def _rpc_details(exc) -> tuple[str | None, float | None]:
    """(quotaId, retryDelay em segundos) a partir dos details do google.rpc, se existirem."""
    quota_id, delay = None, None
    for item in _error_body(exc).get("details") or []:
        if not isinstance(item, dict):
            continue
        for violation in item.get("violations") or []:
            if isinstance(violation, dict) and violation.get("quotaId"):
                quota_id = quota_id or str(violation["quotaId"])
        raw = item.get("retryDelay")
        if raw:
            match = re.match(r"^\s*([\d.]+)s\s*$", str(raw))
            if match:
                delay = float(match.group(1))
    return quota_id, delay


def map_exception(exc: BaseException, *, purpose: str, model: str | None = None) -> GeminiError:
    if isinstance(exc, GeminiError):
        return exc
    if isinstance(exc, httpx.TimeoutException):
        return GeminiError("TIMEOUT", detail=type(exc).__name__)
    if isinstance(exc, httpx.TransportError):
        return GeminiError("CONNECTION_FAILED", retryable=True, detail=type(exc).__name__)
    from google.genai import errors as genai_errors  # import tardio

    if not isinstance(exc, genai_errors.APIError):
        if isinstance(exc, OSError):
            return GeminiError("CONNECTION_FAILED", retryable=True, detail=type(exc).__name__)
        return GeminiError("API_ERROR", detail=f"{type(exc).__name__}: {str(exc)[:300]}")
    code = int(getattr(exc, "code", 0) or 0)
    status = str(getattr(exc, "status", "") or "")
    message = str(getattr(exc, "message", "") or "")
    low = message.lower()
    detail = f"HTTP {code} {status}: {message[:500]}"
    quota_id, delay = _rpc_details(exc)
    if quota_id:
        detail += f" | quotaId={quota_id}"
    model_named = bool(model and model.lower() in low) or "model" in low

    if code == 401 or (code == 400 and "api key not valid" in low):
        return GeminiError("KEY_INVALID", detail=detail)
    if code == 404 or (code == 403 and model_named):
        return GeminiError("MODEL_UNAVAILABLE", detail=detail)
    if code == 403:
        return GeminiError("PERMISSION_DENIED", detail=detail)
    if code == 400 and ("billing" in low or "free tier" in low):
        return GeminiError("BILLING_REQUIRED", detail=detail)
    if code == 400 and "token" in low and "exceed" in low:
        return GeminiError("TOKEN_LIMIT", detail=detail)
    if code == 429:
        if (quota_id and "perday" in quota_id.lower()) or "per day" in low:
            return GeminiError("QUOTA_EXHAUSTED", detail=detail)
        if quota_id and "free" in quota_id.lower() and "limit: 0" in low:
            return GeminiError("BILLING_REQUIRED", detail=detail)
        return GeminiError("RATE_LIMITED", detail=detail, retry_after=delay)
    if code in RETRYABLE_HTTP:
        return GeminiError("SERVER_ERROR", retryable=True, detail=detail, retry_after=delay)
    if purpose == "upload":
        return GeminiError("UPLOAD_FAILED", detail=detail)
    return GeminiError("API_ERROR", detail=detail)


def _enum(value) -> str | None:
    if value is None:
        return None
    return str(getattr(value, "value", value))


def next_free_model(failed: str) -> str | None:
    """Próximo modelo da lista de permissão depois do que falhou (troca única, research R1)."""
    options = [m for m in FREE_VIDEO_FLASH_LITE if m != failed]
    return options[0] if options else None


# ------------------------------------------------------------------ cliente

@dataclass
class Generation:
    text: str
    finish_reason: str | None
    input_tokens: int | None
    output_tokens: int | None
    model: str


class GeminiClient:
    def __init__(self, settings, client: Any = None, sleep: Callable[[float], None] = time.sleep,
                 clock: Callable[[], float] = time.monotonic):
        self.settings = settings
        self.api_key = settings.GEMINI_API_KEY.get_secret_value().strip()
        if not self.api_key:
            raise GeminiError("KEY_MISSING")
        self.sleep = sleep
        self.clock = clock
        self.model = settings.GEMINI_MODEL
        self.switched = False
        self.retries_used = 0
        if client is None:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=self.api_key,
                                  http_options=types.HttpOptions(timeout=settings.GEMINI_TIMEOUT_SECONDS * 1000))
        self.client = client

    def _call(self, purpose: str, fn: Callable[[], Any], *, model: str | None = None) -> Any:
        while True:
            try:
                return fn()
            except Exception as exc:
                error = map_exception(exc, purpose=purpose, model=model)
                error.detail = scrub(error.detail, self.api_key) if error.detail else None
                if error.code in RETRY_CODES and error.retryable and self.retries_used < 1:
                    self.retries_used += 1
                    wait = error.retry_after if error.retry_after is not None else DEFAULT_RETRY_WAIT_S
                    self.sleep(min(wait, MAX_RETRY_DELAY_S))
                    continue
                raise error from None

    # -------------------------------------------------------------- geração
    def generate(self, contents, config) -> Generation:
        """Gera com o modelo atual; em MODEL_UNAVAILABLE troca UMA vez para outro modelo gratuito.

        `config` é a configuração ou uma função modelo → configuração, refeita a cada troca.
        """
        while True:
            model = self.model
            current = config(model) if callable(config) else config
            try:
                response = self._call("generation", lambda: self.client.models.generate_content(
                    model=model, contents=contents, config=current), model=model)
            except GeminiError as error:
                substitute = next_free_model(model) if error.code == "MODEL_UNAVAILABLE" else None
                if substitute and not self.switched:
                    self.switched = True
                    self.model = substitute
                    logger.warning("gemini_model_switched from=%s to=%s reason=%s", model, substitute, error.code)
                    continue
                if error.code == "MODEL_UNAVAILABLE" and self.switched:
                    raise GeminiError("NO_FREE_MODEL", detail=error.detail) from None
                raise
            return self._read(response, model)

    def _read(self, response, model: str) -> Generation:
        usage = getattr(response, "usage_metadata", None)
        candidates = getattr(response, "candidates", None) or []
        finish = _enum(getattr(candidates[0], "finish_reason", None)) if candidates else None
        finish = finish.removeprefix("FinishReason.") if finish else None
        feedback = getattr(response, "prompt_feedback", None)
        block = _enum(getattr(feedback, "block_reason", None)) if feedback else None
        if block or finish in BLOCK_FINISH_REASONS:
            raise GeminiError("BLOCKED", detail=block or finish)
        try:
            text = response.text
        except Exception:
            text = None
        if not text or not str(text).strip():
            raise GeminiError("EMPTY_RESPONSE", detail=f"finish_reason={finish}")
        return Generation(text=str(text), finish_reason=finish, model=model,
                          input_tokens=getattr(usage, "prompt_token_count", None) if usage else None,
                          output_tokens=getattr(usage, "candidates_token_count", None) if usage else None)

    # -------------------------------------------------------------- arquivos
    def upload_video(self, path: Path, display_name: str, remote: RemoteFile):
        try:
            uploaded = self._call("upload", lambda: self.client.files.upload(
                file=str(path), config={"mime_type": "video/mp4", "display_name": display_name}))
        except GeminiError as exc:
            if exc.code in ("API_ERROR", "CONNECTION_FAILED", "TIMEOUT", "SERVER_ERROR"):
                raise GeminiError("UPLOAD_FAILED", detail=f"{exc.code}: {exc.detail}") from None
            raise
        remote.name = getattr(uploaded, "name", None)
        return uploaded

    def wait_active(self, file, remote: RemoteFile):
        start = self.clock()
        current = file
        while True:
            state = (_enum(getattr(current, "state", None)) or "STATE_UNSPECIFIED").removeprefix("FileState.")
            remote.states.append(state)
            if state == "ACTIVE":
                remote.final_state = state
                return current
            if state == "FAILED":
                remote.final_state = state
                err = getattr(current, "error", None)
                raise GeminiError("FILE_PROCESSING_FAILED", detail=str(getattr(err, "message", err) or "")[:300])
            if self.clock() - start >= self.settings.GEMINI_TIMEOUT_SECONDS:
                remote.final_state = f"{state} (timeout)"
                raise GeminiError("FILE_PROCESSING_TIMEOUT", detail=f"> {self.settings.GEMINI_TIMEOUT_SECONDS} s")
            self.sleep(self.settings.GEMINI_POLL_INTERVAL_SECONDS)
            current = self._call("file_poll", lambda: self.client.files.get(name=remote.name))

    def delete_file(self, remote: RemoteFile) -> None:
        if not remote.name:
            return
        try:
            self._call("file_delete", lambda: self.client.files.delete(name=remote.name))
            remote.deleted = True
        except GeminiError as exc:  # nunca interrompe; fica registrado
            remote.deleted = False
            remote.delete_error = f"FILE_DELETE_FAILED: {exc.detail or exc.code}"

    @contextmanager
    def remote_video(self, path: Path, display_name: str, remote: RemoteFile,
                     on_stage: Callable[[str], None] = lambda _s: None):
        """Upload + espera até ACTIVE; garante a exclusão no fim sempre que houver name."""
        try:
            on_stage("uploading")
            uploaded = self.upload_video(path, display_name, remote)
            on_stage("processing_remote")
            yield self.wait_active(uploaded, remote)
        finally:
            self.delete_file(remote)


# ------------------------------------------------------------------ narrador

def generation_config(model: str, duration: float):
    from google.genai import types

    tuning: dict[str, Any] = {}
    if model == TUNED_MODEL:
        tuning["thinking_config"] = types.ThinkingConfig(thinking_level=types.ThinkingLevel.MEDIUM)
        if duration <= HIGH_DETAIL_MAX_SECONDS:
            tuning["media_resolution"] = types.MediaResolution.MEDIA_RESOLUTION_HIGH
    return types.GenerateContentConfig(
        system_instruction=prompts.NARRATION_SYSTEM_PROMPT,
        response_mime_type="application/json",
        response_json_schema=narration.NARRATION_SCHEMA,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        **tuning,
    )


class GeminiNarrator(Narrator):
    def __init__(self, settings, client_factory: Callable[[], GeminiClient] | None = None) -> None:
        self.settings = settings
        self.client_factory = client_factory or (lambda: GeminiClient(settings))

    def health_check(self) -> None:
        s = self.settings
        if not s.GEMINI_API_KEY.get_secret_value().strip():
            raise NarratorNotConfigured("key")
        if not s.GEMINI_FREE_TIER_CONFIRMED:
            raise NarratorNotConfigured("free_tier")
        if not s.GEMINI_VIDEO_UPLOAD_AUTHORIZED:
            raise NarratorNotConfigured("upload_authorization")
        if s.GEMINI_MODEL not in FREE_VIDEO_FLASH_LITE:
            raise NarratorNotConfigured("model")

    def narrate(self, video_path: Path, context: ProjectContext, project_id: uuid.UUID,
                on_stage: Callable[[str], None]) -> NarrationResult:
        begin = time.monotonic()
        real_duration = float(context.duration_seconds or 0)
        try:
            client = self.client_factory()
            remote = RemoteFile()
            with client.remote_video(video_path, f"nocturne-{project_id.hex[:8]}", remote, on_stage) as active:
                on_stage("generating")
                generation = client.generate([active, *prompts.build_contents(context, real_duration)],
                                             lambda model: generation_config(model, real_duration))
        except GeminiError as exc:
            raise NarrationFailed(exc.code, exc.detail) from None
        on_stage("validating_response")
        raw, _ = narration.extract_json(generation.text)
        status, checks = narration.validate_all(raw, real_duration, generation.finish_reason)
        if status != "passed":
            failed = [c["message"] for c in checks if not c["passed"] and c["severity"] == "blocking"]
            raise NarrationFailed(narration.failure_code(checks), "; ".join(failed)[:500])
        from datetime import datetime, timezone

        document = narration.to_document(raw, real_duration, generation.model, datetime.now(UTC))
        return NarrationResult(document=document, model=generation.model, input_tokens=generation.input_tokens,
                               output_tokens=generation.output_tokens,
                               elapsed_ms=int((time.monotonic() - begin) * 1000),
                               remote_file_deleted=bool(remote.deleted))
