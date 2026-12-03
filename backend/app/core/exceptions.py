"""Erros da aplicação, envelope de erro padrão, X-Request-ID e logging sem dados sensíveis."""

import logging
import re
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("nocturne")

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")


class AppError(Exception):
    def __init__(
        self,
        code: str,
        status_code: int,
        message: str,
        details: list[dict] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.status_code = status_code
        self.message = message
        self.details = details
        self.headers = headers


def error_body(code: str, message: str, details: list[dict] | None = None) -> dict:
    error: dict = {"code": code, "message": message}
    if details:
        error["details"] = details
    return {"error": error}


_HTTP_CODES = {
    401: ("UNAUTHORIZED", "Autenticação necessária."),
    404: ("PROJECT_NOT_FOUND", "Recurso não encontrado."),
    405: ("VALIDATION_ERROR", "Método não permitido."),
}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return JSONResponse(
            error_body(exc.code, exc.message, exc.details), exc.status_code, headers=exc.headers
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        details = []
        for err in exc.errors():
            loc = [str(part) for part in err.get("loc", ()) if part not in ("body", "query", "path")]
            details.append({"field": ".".join(loc) or "body", "issue": err.get("msg", "inválido")})
        return JSONResponse(error_body("VALIDATION_ERROR", "Dados inválidos.", details), 422)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException):
        code, message = _HTTP_CODES.get(exc.status_code, ("VALIDATION_ERROR", "Requisição inválida."))
        return JSONResponse(error_body(code, message), exc.status_code, headers=exc.headers)

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        logger.error("unhandled_error request_id=%s type=%s", request_id_var.get(), type(exc).__name__,
                     exc_info=exc)
        return JSONResponse(error_body("INTERNAL_ERROR", "Erro inesperado."), 500,
                            headers={"X-Request-ID": request_id_var.get()})


async def request_context_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
    if not re.fullmatch(r"[A-Za-z0-9-]{1,64}", request_id):
        request_id = uuid.uuid4().hex
    token = request_id_var.set(request_id)
    try:
        response = await call_next(request)
    except Exception as exc:  # erro não tratado: 500 genérico, detalhe só no log, com o request_id
        logger.error("unhandled_error request_id=%s type=%s", request_id, type(exc).__name__, exc_info=exc)
        response = JSONResponse(error_body("INTERNAL_ERROR", "Erro inesperado."), 500)
    finally:
        request_id_var.reset(token)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


_SENSITIVE_PATTERNS = [
    (re.compile(r"(?i)(authorization\s*[:=]\s*)(bearer\s+)?\S+"), r"\1***"),
    (re.compile(r"(?i)\b(password|senha|access_token|token|sig)(\s*[:=]\s*)\S+"), r"\1\2***"),
    (re.compile(r"(?i)(postgres(?:ql)?(?:\+\w+)?://)[^\s]+"), r"\1***"),
    (re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+"), "***jwt***"),
    # Chave do Google/Gemini (feature 006): padrão AIza… e o parâmetro ?key= de URLs.
    (re.compile(r"AIza[0-9A-Za-z_\-]{20,}"), "[REDACTED]"),
    (re.compile(r"(?i)([?&](?:key|api_key)=)[^&\s]+"), r"\1[REDACTED]"),
    (re.compile(r"(?i)\b((?:x-goog-api-key|GEMINI_API_KEY|GOOGLE_API_STUDIO)\s*[:=]\s*)\S+"), r"\1[REDACTED]"),
]


def redact(text: str) -> str:
    for pattern, replacement in _SENSITIVE_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


class RedactingFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        record.msg = redact(message)
        record.args = ()
        return True


def setup_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    handler.addFilter(RedactingFilter())
    # O filtro no handler de "nocturne" redige o registro antes de ele seguir para o logger raiz,
    # já que todos os módulos usam loggers filhos ("nocturne.auth", "nocturne.projects"...).
    app_logger = logging.getLogger("nocturne")
    app_logger.handlers = [handler]
    app_logger.setLevel(level.upper())
    app_logger.propagate = True
