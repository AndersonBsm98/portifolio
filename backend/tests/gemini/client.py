"""Cliente da POC Gemini (feature 005): wrapper fino do SDK google-genai.

Regras (research R1, R3, R6):
- no máximo GENERATION_BUDGET gerações e 1 retentativa por ciclo;
- no máximo 1 troca automática de modelo, só para Flash-Lite gratuitos com vídeo;
- nunca usa tools, cached_content nem retentativa automática do SDK;
- a chave nunca entra em mensagens, exceções ou registros.
"""

from __future__ import annotations

import re
import time
import uuid
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import httpx

from tests.gemini.settings import GeminiSettings

# fonte: ai.google.dev/gemini-api/docs/pricing e /models, consultados em 2026-12-01
FREE_VIDEO_FLASH_LITE = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite")
EXCLUDED_VARIANTS = ("tts", "image", "live", "audio", "embedding")
BLOCK_FINISH_REASONS = {"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"}
RETRYABLE_HTTP = {500, 503, 504}
MAX_RETRY_DELAY_S = 30.0
DEFAULT_RETRY_WAIT_S = 5.0
TOKENS_PER_VIDEO_SECOND = 300
INPUT_SAFETY_FACTOR = 0.8

MESSAGES = {
    "KEY_MISSING": "Chave do Gemini não configurada. Defina GEMINI_API_KEY (ou GOOGLE_API_STUDIO) em backend/.env.",
    "KEY_INVALID": "A chave do Gemini foi recusada. Gere outra em aistudio.google.com/apikey.",
    "PERMISSION_DENIED": "A chave não tem permissão para este recurso.",
    "MODEL_UNAVAILABLE": "O modelo solicitado não está disponível para esta chave.",
    "NO_FREE_MODEL": "Nenhum modelo Flash-Lite gratuito com suporte a vídeo foi encontrado para esta chave.",
    "BILLING_REQUIRED": "O Google exige faturamento para este modelo/recurso. A POC não usa recursos pagos.",
    "FREE_TIER_NOT_CONFIRMED": "Gratuidade não confirmada. Confira em aistudio.google.com que o projeto está sem "
                               "faturamento e defina GEMINI_FREE_TIER_CONFIRMED=true em backend/.env.",
    "RATE_LIMITED": "Limite de requisições por minuto atingido.",
    "QUOTA_EXHAUSTED": "Cota diária gratuita esgotada. Tente novamente depois da meia-noite (horário do Pacífico).",
    "TOKEN_LIMIT": "A entrada excede o limite de tokens do modelo.",
    "TRUNCATED": "A resposta foi cortada pelo limite de tokens de saída.",
    "TIMEOUT": "Tempo limite excedido na chamada ao Gemini.",
    "CONNECTION_FAILED": "Falha de conexão com a API do Gemini.",
    "VIDEO_NOT_FOUND": "Vídeo não encontrado.",
    "VIDEO_FORMAT": "Vídeo em formato não suportado ou ilegível.",
    "VIDEO_TOO_LARGE": "Vídeo maior que o limite da Files API.",
    "VIDEO_TOO_LONG": "Vídeo mais longo que o suportado pelo limite de tokens do modelo. Estratégia alternativa "
                      "necessária e não executada.",
    "UPLOAD_NOT_AUTHORIZED": "Envio não autorizado. Se o vídeo não contém dados confidenciais, pessoais sensíveis "
                             "ou credenciais, defina GEMINI_VIDEO_UPLOAD_AUTHORIZED=true em backend/.env.",
    "UPLOAD_FAILED": "Falha no upload do vídeo para a Files API.",
    "FILE_PROCESSING_FAILED": "O Gemini não conseguiu processar o vídeo (estado FAILED).",
    "FILE_PROCESSING_TIMEOUT": "O vídeo não ficou ACTIVE dentro do tempo limite.",
    "FILE_DELETE_FAILED": "Não foi possível excluir o arquivo remoto (expira sozinho em 48 h).",
    "EMPTY_RESPONSE": "O modelo devolveu uma resposta sem texto.",
    "BLOCKED": "A resposta foi bloqueada pelos filtros de segurança do Gemini.",
    "SCHEMA_UNSUPPORTED": "O modelo recusou o schema de resposta estruturada. Rode de novo com "
                          "GEMINI_STRUCTURED_OUTPUT=false.",
    "INVALID_JSON": "A resposta não contém JSON válido.",
    "TIMESTAMPS_INCONSISTENT": "Os timestamps da narração são inconsistentes com o vídeo.",
    "VALIDATION_FAILED": "A narração reprovou em validações automáticas bloqueantes.",
    "BUDGET_EXCEEDED": "Orçamento de gerações do ciclo esgotado.",
    "SERVER_ERROR": "Erro interno do Gemini.",
    "API_ERROR": "Erro da API do Gemini.",
}


class GeminiError(Exception):
    def __init__(self, code: str, message: str | None = None, *, retryable: bool = False,
                 detail: str | None = None, retry_after: float | None = None):
        self.code = code
        self.message = message or MESSAGES.get(code, code)
        self.retryable = retryable
        self.detail = detail
        self.retry_after = retry_after
        super().__init__(f"[{code}] {self.message}" + (f" ({detail})" if detail else ""))

    def to_dict(self) -> dict:
        return {"code": self.code, "message": self.message, "retryable": self.retryable, "detail": self.detail}


@dataclass
class GeminiCall:
    kind: str  # metadata | file | generation
    purpose: str  # model_get | model_list | text | upload | file_poll | narration | file_delete
    attempt: int = 1
    started_at: str = ""
    elapsed_seconds: float | None = None
    status_code: int | None = None
    status: str | None = None
    model: str | None = None
    model_version: str | None = None
    response_id: str | None = None
    prompt_tokens: int | None = None
    output_tokens: int | None = None
    thoughts_tokens: int | None = None
    total_tokens: int | None = None
    prompt_tokens_by_modality: dict | None = None
    traffic_type: str | None = None
    finish_reason: str | None = None
    block_reason: str | None = None
    error: dict | None = None

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class ModelSelection:
    requested: str
    used: str
    switched: bool = False
    switch_reason: str | None = None
    candidates: list[str] = field(default_factory=list)
    free_video_allowlist: list[str] = field(default_factory=lambda: list(FREE_VIDEO_FLASH_LITE))
    allowlist_source: str = "ai.google.dev/gemini-api/docs/pricing e /models (consultados em 2026-12-01)"
    display_name: str | None = None
    version: str | None = None
    input_token_limit: int | None = None
    output_token_limit: int | None = None
    max_video_seconds: float | None = None

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RemoteFile:
    name: str | None = None
    display_name: str | None = None
    size_bytes: int | None = None
    mime_type: str | None = None
    sha256_hash: str | None = None
    states: list[dict] = field(default_factory=list)
    final_state: str | None = None
    upload_seconds: float | None = None
    processing_seconds: float | None = None
    expiration_time: str | None = None
    deleted: bool | None = None
    delete_error: str | None = None

    def to_dict(self) -> dict:
        return asdict(self)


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
        return GeminiError("TIMEOUT", retryable=True, detail=type(exc).__name__)
    if isinstance(exc, httpx.TransportError):
        return GeminiError("CONNECTION_FAILED", retryable=True, detail=type(exc).__name__)
    from google.genai import errors as genai_errors  # import tardio: unit tests não precisam do SDK real

    if not isinstance(exc, genai_errors.APIError):
        return GeminiError("CONNECTION_FAILED" if isinstance(exc, OSError) else "API_ERROR",
                           detail=f"{type(exc).__name__}: {str(exc)[:300]}")
    code = int(getattr(exc, "code", 0) or 0)
    status = str(getattr(exc, "status", "") or "")
    message = str(getattr(exc, "message", "") or "")
    low = message.lower()
    detail = f"HTTP {code} {status}: {message[:500]}"
    quota_id, delay = _rpc_details(exc)
    if quota_id:
        detail += f" | quotaId={quota_id}"
    if delay is not None:
        detail += f" | retryDelay={delay:g}s"
    model_named = bool(model and model.lower() in low) or "model" in low

    if code == 401 or (code == 400 and "api key not valid" in low):
        return GeminiError("KEY_INVALID", detail=detail)
    if code == 404 or (code == 403 and model_named):
        return GeminiError("MODEL_UNAVAILABLE", detail=detail)
    if code == 403:
        return GeminiError("PERMISSION_DENIED", detail=detail)
    if code == 400 and ("billing" in low or "free tier" in low):
        return GeminiError("BILLING_REQUIRED", detail=detail)
    if code == 400 and ("schema" in low or "response_json_schema" in low):
        return GeminiError("SCHEMA_UNSUPPORTED", detail=detail)
    if code == 400 and "token" in low and "exceed" in low:
        return GeminiError("TOKEN_LIMIT", detail=detail)
    if code == 429:
        if (quota_id and "perday" in quota_id.lower()) or "per day" in low:
            return GeminiError("QUOTA_EXHAUSTED", detail=detail)
        if quota_id and "free" in quota_id.lower() and "limit: 0" in low:
            return GeminiError("BILLING_REQUIRED", detail=detail)
        retryable = delay is not None and delay <= MAX_RETRY_DELAY_S
        return GeminiError("RATE_LIMITED", retryable=retryable, detail=detail, retry_after=delay)
    if code in RETRYABLE_HTTP:
        return GeminiError("SERVER_ERROR", retryable=True, detail=detail)
    if purpose == "upload":
        return GeminiError("UPLOAD_FAILED", detail=detail)
    return GeminiError("API_ERROR", detail=detail)


# ------------------------------------------------------------------ runner

def _model_base(name: str) -> str:
    base = name.removeprefix("models/")
    base = re.sub(r"-preview.*$", "", base)
    base = re.sub(r"-(\d{2}-\d{4}|\d{3,})$", "", base)  # sufixos de data/versão, ex.: -09-2025, -001
    return base


def _version_key(name: str) -> tuple:
    match = re.search(r"gemini-(\d+)\.(\d+)", name)
    major, minor = (int(match.group(1)), int(match.group(2))) if match else (0, 0)
    stable = "preview" not in name
    return (major, minor, stable)


def _enum(value) -> str | None:
    if value is None:
        return None
    return str(getattr(value, "value", value))


class GeminiRunner:
    GENERATION_BUDGET = 3

    def __init__(self, settings: GeminiSettings, client: Any = None, sleep: Callable[[float], None] = time.sleep,
                 clock: Callable[[], float] = time.perf_counter):
        if not settings.api_key:
            raise GeminiError("KEY_MISSING")
        self.settings = settings
        self.sleep = sleep
        self.clock = clock
        self.calls: list[GeminiCall] = []
        self.generations = 0
        self.retries_used = 0
        self.selection = ModelSelection(requested=settings.GEMINI_MODEL, used=settings.GEMINI_MODEL)
        if client is None:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=settings.api_key,
                                  http_options=types.HttpOptions(timeout=settings.GEMINI_TIMEOUT_SECONDS * 1000))
        self.client = client

    # -------------------------------------------------------------- núcleo
    def _call(self, kind: str, purpose: str, fn: Callable[[], Any], *, model: str | None = None) -> tuple[Any, GeminiCall]:
        attempt = 1
        while True:
            if kind == "generation":
                if self.generations >= self.GENERATION_BUDGET:
                    raise GeminiError("BUDGET_EXCEEDED", detail=f"máximo de {self.GENERATION_BUDGET} gerações")
                self.generations += 1
            call = GeminiCall(kind=kind, purpose=purpose, attempt=attempt, model=model,
                              started_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
            self.calls.append(call)
            start = self.clock()
            try:
                result = fn()
                call.elapsed_seconds = round(self.clock() - start, 3)
                call.status_code = 200
                return result, call
            except Exception as exc:  # noqa: BLE001 — convertido para GeminiError sem a chave
                call.elapsed_seconds = round(self.clock() - start, 3)
                error = map_exception(exc, purpose=purpose, model=model)
                call.status_code = getattr(exc, "code", None) if isinstance(getattr(exc, "code", None), int) else None
                call.status = _enum(getattr(exc, "status", None)) or None
                call.error = error.to_dict()
                if error.retryable and self.retries_used < self.settings.GEMINI_MAX_RETRIES:
                    self.retries_used += 1
                    attempt += 1
                    self.sleep(error.retry_after if error.retry_after is not None else DEFAULT_RETRY_WAIT_S)
                    continue
                raise error from None

    # -------------------------------------------------------------- modelos
    def get_model(self, name: str | None = None) -> ModelSelection:
        name = name or self.selection.used
        model, _ = self._call("metadata", "model_get", lambda: self.client.models.get(model=name), model=name)
        sel = self.selection
        sel.display_name = getattr(model, "display_name", None)
        sel.version = getattr(model, "version", None)
        sel.input_token_limit = getattr(model, "input_token_limit", None)
        sel.output_token_limit = getattr(model, "output_token_limit", None)
        sel.max_video_seconds = (round(sel.input_token_limit * INPUT_SAFETY_FACTOR / TOKENS_PER_VIDEO_SECOND, 1)
                                 if sel.input_token_limit else None)
        return sel

    def pick_substitute(self, failed: str) -> str:
        listed, _ = self._call("metadata", "model_list", lambda: list(self.client.models.list()))
        candidates = []
        for model in listed:
            name = str(getattr(model, "name", "") or "").removeprefix("models/")
            actions = getattr(model, "supported_actions", None) or []
            if ("flash-lite" not in name or any(v in name for v in EXCLUDED_VARIANTS)
                    or "generateContent" not in actions or _model_base(name) not in FREE_VIDEO_FLASH_LITE):
                continue
            candidates.append(name)
        self.selection.candidates = sorted(set(candidates), key=_version_key, reverse=True)
        options = [c for c in self.selection.candidates if c != failed and _model_base(c) != _model_base(failed)]
        if not options:
            raise GeminiError("NO_FREE_MODEL", detail=f"candidatos: {self.selection.candidates or 'nenhum'}")
        return options[0]

    def switch_model(self, reason: GeminiError) -> ModelSelection:
        if self.selection.switched:
            raise reason
        substitute = self.pick_substitute(self.selection.used)
        self.selection.switched = True
        self.selection.switch_reason = f"{reason.code}: {reason.detail or reason.message}"
        self.selection.used = substitute
        self.get_model(substitute)
        return self.selection

    # -------------------------------------------------------------- geração
    def generate(self, contents, *, purpose: str, config) -> tuple[Any, GeminiCall]:
        assert not getattr(config, "tools", None), "tools são proibidas nesta POC (FR-018a)"
        assert not getattr(config, "cached_content", None), "cached_content é proibido nesta POC (FR-018a)"
        model = self.selection.used
        response, call = self._call(
            "generation", purpose,
            lambda: self.client.models.generate_content(model=model, contents=contents, config=config), model=model)
        call.model_version = getattr(response, "model_version", None)
        call.response_id = getattr(response, "response_id", None)
        usage = getattr(response, "usage_metadata", None)
        if usage is not None:
            call.prompt_tokens = getattr(usage, "prompt_token_count", None)
            call.output_tokens = getattr(usage, "candidates_token_count", None)
            call.thoughts_tokens = getattr(usage, "thoughts_token_count", None)
            call.total_tokens = getattr(usage, "total_token_count", None)
            details = getattr(usage, "prompt_tokens_details", None) or []
            by_mod = {_enum(getattr(d, "modality", None)) or "?": getattr(d, "token_count", None) for d in details}
            call.prompt_tokens_by_modality = by_mod or None
            call.traffic_type = _enum(getattr(usage, "traffic_type", None))
        candidates = getattr(response, "candidates", None) or []
        call.finish_reason = _enum(getattr(candidates[0], "finish_reason", None)) if candidates else None
        feedback = getattr(response, "prompt_feedback", None)
        call.block_reason = _enum(getattr(feedback, "block_reason", None)) if feedback else None
        if call.block_reason or (call.finish_reason in BLOCK_FINISH_REASONS):
            error = GeminiError("BLOCKED", detail=call.block_reason or call.finish_reason)
            call.error = error.to_dict()
            raise error
        try:
            text = response.text
        except Exception:  # noqa: BLE001 — partes sem texto
            text = None
        if not text or not str(text).strip():
            error = GeminiError("EMPTY_RESPONSE", detail=f"finish_reason={call.finish_reason}")
            call.error = error.to_dict()
            raise error
        return response, call

    # -------------------------------------------------------------- arquivos
    def upload_video(self, path: Path, remote: RemoteFile):
        remote.display_name = f"poc005-{uuid.uuid4().hex[:8]}"
        start = self.clock()
        try:
            uploaded, _ = self._call("file", "upload", lambda: self.client.files.upload(
                file=str(path), config={"mime_type": "video/mp4", "display_name": remote.display_name}))
        except GeminiError as exc:
            if exc.code in ("API_ERROR", "CONNECTION_FAILED", "TIMEOUT", "SERVER_ERROR"):
                raise GeminiError("UPLOAD_FAILED", detail=f"{exc.code}: {exc.detail or exc.message}") from None
            raise
        remote.upload_seconds = round(self.clock() - start, 3)
        self._fill_remote(remote, uploaded)
        return uploaded

    def _fill_remote(self, remote: RemoteFile, file) -> None:
        remote.name = getattr(file, "name", None) or remote.name
        remote.size_bytes = getattr(file, "size_bytes", None) or remote.size_bytes
        remote.mime_type = getattr(file, "mime_type", None) or remote.mime_type
        remote.sha256_hash = getattr(file, "sha256_hash", None) or remote.sha256_hash
        expiration = getattr(file, "expiration_time", None)
        if expiration is not None:
            remote.expiration_time = str(expiration)

    def wait_active(self, file, remote: RemoteFile):
        start = self.clock()
        current = file
        while True:
            state = _enum(getattr(current, "state", None)) or "STATE_UNSPECIFIED"
            state = state.removeprefix("FileState.")
            remote.states.append({"state": state, "at_seconds": round(self.clock() - start, 3)})
            if state == "ACTIVE":
                remote.final_state = "ACTIVE"
                remote.processing_seconds = round(self.clock() - start, 3)
                return current
            if state == "FAILED":
                remote.final_state = "FAILED"
                remote.processing_seconds = round(self.clock() - start, 3)
                err = getattr(current, "error", None)
                raise GeminiError("FILE_PROCESSING_FAILED", detail=str(getattr(err, "message", err) or "")[:300] or None)
            if self.clock() - start >= self.settings.GEMINI_TIMEOUT_SECONDS:
                remote.final_state = "PROCESSING (timeout)"
                remote.processing_seconds = round(self.clock() - start, 3)
                raise GeminiError("FILE_PROCESSING_TIMEOUT",
                                  detail=f"> {self.settings.GEMINI_TIMEOUT_SECONDS} s; último estado {state}")
            self.sleep(self.settings.GEMINI_POLL_INTERVAL_SECONDS)
            current, _ = self._call("file", "file_poll", lambda: self.client.files.get(name=remote.name))
            self._fill_remote(remote, current)

    def delete_file(self, remote: RemoteFile) -> None:
        if not remote.name:
            return
        try:
            self._call("file", "file_delete", lambda: self.client.files.delete(name=remote.name))
            remote.deleted = True
        except Exception as exc:  # noqa: BLE001 — nunca interrompe; vira achado
            remote.deleted = False
            error = exc if isinstance(exc, GeminiError) else map_exception(exc, purpose="file_delete")
            remote.delete_error = f"FILE_DELETE_FAILED: {error.detail or error.message}"

    @contextmanager
    def remote_video(self, path: Path, remote: RemoteFile):
        """Upload + espera até ACTIVE; garante a exclusão no fim sempre que houver name."""
        try:
            uploaded = self.upload_video(path, remote)
            yield self.wait_active(uploaded, remote)
        finally:
            self.delete_file(remote)
