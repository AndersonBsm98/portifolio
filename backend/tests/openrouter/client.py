"""Cliente HTTP mínimo do OpenRouter para a POC 004.

Regras (research R3–R5): só o modelo ":free" configurado, sem lista de fallback; no máximo 5 requisições de
geração por ciclo; no máximo 1 retentativa no ciclo; a chave só vai no cabeçalho Authorization.
"""

import time
from dataclasses import asdict, dataclass, field
from datetime import datetime
from typing import Any, Literal

import httpx

from tests.openrouter.settings import PocSettings

GENERATION_BUDGET = 5
MAX_RETRY_AFTER_SECONDS = 30
DEFAULT_RETRY_WAIT_SECONDS = 5

MESSAGES = {
    "KEY_MISSING": "Chave do OpenRouter não configurada em backend/.env (OPENROUTER_API_KEY).",
    "KEY_INVALID": "Chave do OpenRouter inválida ou revogada.",
    "MODEL_UNAVAILABLE": "Modelo indisponível no OpenRouter.",
    "MODEL_NOT_FREE": "O modelo não é gratuito ou a resposta veio de outro modelo; a POC não usa modelos pagos.",
    "MODEL_NO_VISUAL_INPUT": "O modelo não aceita entrada visual (imagem ou vídeo).",
    "CREDITS_REQUIRED": "O OpenRouter exigiu créditos; a POC não usa modelo pago.",
    "RATE_LIMITED": "Limite de requisições da cota gratuita atingido.",
    "TIMEOUT": "Tempo limite excedido na chamada ao OpenRouter.",
    "CONNECTION_FAILED": "Falha de conexão com o OpenRouter.",
    "VIDEO_NOT_FOUND": "Vídeo não encontrado.",
    "VIDEO_FORMAT": "Formato de vídeo incompatível (esperado MP4 H.264).",
    "VIDEO_TOO_LARGE": "Vídeo maior que o limite configurado.",
    "VIDEO_TOO_LONG": "Vídeo mais longo que o limite configurado.",
    "FRAMES_FAILED": "Falha na extração de frames.",
    "EMPTY_RESPONSE": "Resposta vazia do modelo.",
    "INVALID_JSON": "A resposta não contém JSON válido.",
    "TIMESTAMPS_INCONSISTENT": "Timestamps inconsistentes na narração.",
    "VIDEO_REJECTED": "O provedor recusou o vídeo enviado diretamente.",
    "BAD_REQUEST": "O OpenRouter recusou a requisição.",
    "SERVER_ERROR": "Erro no servidor do OpenRouter.",
}

RETRYABLE_CODES = {"TIMEOUT", "CONNECTION_FAILED", "SERVER_ERROR"}


class PocError(Exception):
    def __init__(self, code: str, message: str | None = None, *, retryable: bool = False,
                 detail: str | None = None) -> None:
        self.code = code
        self.message = message or MESSAGES.get(code, code)
        self.retryable = retryable
        self.detail = detail
        super().__init__(f"[{code}] {self.message}" + (f" — {detail}" if detail else ""))

    def to_dict(self) -> dict:
        return {"code": self.code, "message": self.message, "retryable": self.retryable, "detail": self.detail}


@dataclass
class ApiCall:
    kind: Literal["metadata", "generation"]
    purpose: Literal["key_check", "model_check", "text", "video", "frames"]
    attempt: int
    started_at: str
    requested_model: str
    elapsed_seconds: float | None = None
    http_status: int | None = None
    used_model: str | None = None
    generation_id: str | None = None
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    reasoning_tokens: int | None = None
    cost: float | None = None
    finish_reason: str | None = None
    error: dict | None = None
    retry_after: float | None = field(default=None, repr=False)

    def to_dict(self) -> dict:
        data = asdict(self)
        data.pop("retry_after", None)
        return data


def _retry_after(response: httpx.Response) -> float | None:
    value = response.headers.get("retry-after")
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def _api_message(response: httpx.Response) -> str | None:
    try:
        body = response.json()
    except ValueError:
        return (response.text or "")[:300] or None
    error = body.get("error") if isinstance(body, dict) else None
    if isinstance(error, dict):
        text = str(error.get("message") or error.get("code") or "")
        metadata = error.get("metadata")
        if isinstance(metadata, dict):  # o OpenRouter repassa aqui o erro original do provedor
            extra = {k: metadata[k] for k in ("provider_name", "raw", "reasons") if metadata.get(k)}
            if extra:
                text += f" | {extra}"
        return text[:800] or None
    return None


def _base_model(model: str) -> str:
    return model.lower().removesuffix(":free")


class OpenRouterClient:
    def __init__(self, settings: PocSettings, transport: httpx.BaseTransport | None = None,
                 sleep=time.sleep) -> None:
        if not settings.api_key:
            raise PocError("KEY_MISSING")
        if not settings.OPENROUTER_MODEL.endswith(":free"):
            raise PocError("MODEL_NOT_FREE", detail=f"modelo configurado: {settings.OPENROUTER_MODEL}")
        self.settings = settings
        self.model = settings.OPENROUTER_MODEL
        self.calls: list[ApiCall] = []
        self.generation_calls = 0
        self.retries_used = 0
        self._sleep = sleep
        self._http = httpx.Client(
            base_url=settings.OPENROUTER_BASE_URL,
            headers={"Authorization": f"Bearer {settings.api_key}", "Content-Type": "application/json",
                     "X-Title": "Portfolio POC"},
            timeout=httpx.Timeout(settings.OPENROUTER_TIMEOUT_SECONDS, connect=20),
            transport=transport,
        )

    def close(self) -> None:
        self._http.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

    # ------------------------------------------------------------------ núcleo

    def _send_once(self, method: str, path: str, *, kind, purpose, attempt, json) -> tuple[dict, ApiCall]:
        call = ApiCall(kind=kind, purpose=purpose, attempt=attempt, requested_model=self.model,
                       started_at=datetime.now().astimezone().isoformat(timespec="seconds"))
        self.calls.append(call)
        start = time.perf_counter()
        try:
            response = self._http.request(method, path, json=json)
        except httpx.TimeoutException:
            raise self._fail(call, start, PocError("TIMEOUT", retryable=True)) from None
        except httpx.TransportError as exc:
            raise self._fail(call, start, PocError("CONNECTION_FAILED", retryable=True,
                                                   detail=type(exc).__name__)) from None
        call.elapsed_seconds = round(time.perf_counter() - start, 3)
        call.http_status = response.status_code
        if response.status_code >= 400:
            raise self._fail(call, None, self._map_status(response, purpose))
        try:
            body = response.json()
        except ValueError:
            raise self._fail(call, None, PocError("EMPTY_RESPONSE", detail="corpo não é JSON")) from None
        if isinstance(body, dict) and isinstance(body.get("error"), dict):
            # Alguns erros do provedor chegam com HTTP 200 e um objeto "error".
            err = body["error"]
            status = err.get("code") if isinstance(err.get("code"), int) else 502
            fake = httpx.Response(status, json=body, headers=response.headers)
            raise self._fail(call, None, self._map_status(fake, purpose))
        return body, call

    def _fail(self, call: ApiCall, start: float | None, error: PocError) -> PocError:
        if start is not None:
            call.elapsed_seconds = round(time.perf_counter() - start, 3)
        call.error = error.to_dict()
        return error

    def _map_status(self, response: httpx.Response, purpose: str) -> PocError:
        status = response.status_code
        detail = _api_message(response)
        if status == 401:
            return PocError("KEY_INVALID", detail=detail)
        if status == 402:
            return PocError("CREDITS_REQUIRED", detail=detail)
        if status == 404:
            return PocError("MODEL_UNAVAILABLE", detail=detail)
        if status == 429:
            retry_after = _retry_after(response)
            error = PocError("RATE_LIMITED", detail=detail,
                             retryable=retry_after is not None and retry_after <= MAX_RETRY_AFTER_SECONDS)
            error.retry_after = retry_after
            return error
        if status == 400 and purpose == "video":
            return PocError("VIDEO_REJECTED", detail=detail)
        if status >= 500:
            return PocError("SERVER_ERROR", retryable=True, detail=f"HTTP {status}: {detail}")
        return PocError("BAD_REQUEST", detail=f"HTTP {status}: {detail}")

    def _request(self, method: str, path: str, *, kind, purpose, json=None) -> tuple[dict, ApiCall]:
        if kind == "generation":
            if self.generation_calls >= GENERATION_BUDGET:
                raise PocError("RATE_LIMITED", "Orçamento de 5 requisições de geração da POC esgotado.")
        attempt = 1
        while True:
            if kind == "generation":
                self.generation_calls += 1
            try:
                return self._send_once(method, path, kind=kind, purpose=purpose, attempt=attempt, json=json)
            except PocError as error:
                can_retry = (error.retryable and self.retries_used < self.settings.OPENROUTER_MAX_RETRIES
                             and (kind != "generation" or self.generation_calls < GENERATION_BUDGET))
                if not can_retry:
                    raise
                self.retries_used += 1
                attempt += 1
                wait = getattr(error, "retry_after", None) or DEFAULT_RETRY_WAIT_SECONDS
                print(f"  -> {error.code}: nova tentativa em {wait:.0f} s (única permitida no ciclo)")
                self._sleep(wait)

    # ------------------------------------------------------------- metadados

    def get_key(self) -> dict:
        body, _ = self._request("GET", "/key", kind="metadata", purpose="key_check")
        data = body.get("data") or {}
        return {k: data.get(k) for k in ("is_free_tier", "limit", "limit_remaining", "usage", "rate_limit")
                if k in data}

    def get_model_info(self) -> dict:
        body, _ = self._request("GET", f"/models/{self.model}/endpoints", kind="metadata", purpose="model_check")
        data = body.get("data") or {}
        endpoints = data.get("endpoints") or []
        if not endpoints:
            raise PocError("MODEL_UNAVAILABLE", detail="nenhum endpoint publicado para o modelo")
        for endpoint in endpoints:
            pricing = endpoint.get("pricing") or {}
            if any(str(pricing.get(k, "0")) not in ("0", "0.0") for k in ("prompt", "completion")):
                raise PocError("MODEL_NOT_FREE", detail=f"pricing={pricing}")
        if not any(endpoint.get("status", 0) == 0 for endpoint in endpoints):
            raise PocError("MODEL_UNAVAILABLE", detail="nenhum endpoint ativo (status != 0)")
        architecture = data.get("architecture") or {}
        first = endpoints[0]
        return {
            "available": True,
            "input_modalities": architecture.get("input_modalities") or [],
            "free": True,
            "provider": ", ".join(sorted({str(e.get("provider_name")) for e in endpoints})),
            "context_length": first.get("context_length"),
            "max_completion_tokens": first.get("max_completion_tokens"),
        }

    # --------------------------------------------------------------- geração

    def chat(self, messages: list[dict], *, purpose: str, max_tokens: int,
             response_format: dict | None = None) -> tuple[dict, ApiCall]:
        payload: dict[str, Any] = {"model": self.model, "temperature": 0.2, "max_tokens": max_tokens,
                                   "messages": messages}
        if response_format:
            payload["response_format"] = response_format
        body, call = self._request("POST", "/chat/completions", kind="generation", purpose=purpose, json=payload)
        usage = body.get("usage") or {}
        choice = (body.get("choices") or [{}])[0]
        call.generation_id = body.get("id")
        call.used_model = body.get("model")
        call.prompt_tokens = usage.get("prompt_tokens")
        call.completion_tokens = usage.get("completion_tokens")
        call.reasoning_tokens = (usage.get("completion_tokens_details") or {}).get("reasoning_tokens")
        call.cost = usage.get("cost")
        call.finish_reason = choice.get("finish_reason")
        if (call.cost or 0) > 0:
            raise self._fail(call, None, PocError("MODEL_NOT_FREE", detail=f"custo informado: {call.cost}"))
        if call.used_model and _base_model(call.used_model) != _base_model(self.model):
            raise self._fail(call, None, PocError("MODEL_NOT_FREE", detail=f"modelo usado: {call.used_model}"))
        content = (choice.get("message") or {}).get("content")
        if not content or not str(content).strip():
            raise self._fail(call, None, PocError("EMPTY_RESPONSE", detail=f"finish_reason={call.finish_reason}"))
        return body, call


def content_of(body: dict) -> str:
    return str(((body.get("choices") or [{}])[0].get("message") or {}).get("content") or "")
