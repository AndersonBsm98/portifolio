"""Aplicação FastAPI do backend Nocturne (monólito modular).

Rodar com 1 worker: o rate limit, o limite diário e o executor de jobs vivem em memória.
    uvicorn app.main:app --host 127.0.0.1 --port 8000
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.auth.router import router as auth_router
from app.auth.service import LoginRateLimiter
from app.certifications.router import router as certifications_router
from app.core import database
from app.core.config import Settings, get_settings
from app.core.exceptions import (
    register_exception_handlers,
    request_context_middleware,
    setup_logging,
)
from app.core.security import get_current_user
from app.experiences.router import router as experiences_router
from app.integrations.ai.base import Narrator, NarratorNotConfigured, SpeechSynthesizer
from app.integrations.ai.gemini import GeminiNarrator
from app.integrations.ai.tts import NullSynthesizer, PiperSynthesizer
from app.integrations.storage.base import MediaKind, MediaStorage
from app.integrations.storage.local import LocalMediaStorage
from app.projects import repository
from app.projects.jobs import JobRunner
from app.projects.media_router import router as media_router
from app.projects.router import router as projects_router

logger = logging.getLogger("nocturne.app")


def _default_narrator(settings: Settings) -> Narrator:
    return GeminiNarrator(settings)


def _default_synthesizer(settings: Settings) -> SpeechSynthesizer:
    if settings.TTS_PROVIDER == "local":
        return PiperSynthesizer(settings.TTS_BIN, settings.TTS_VOICE_MODEL)
    return NullSynthesizer()


def create_app(settings: Settings | None = None, *, narrator: Narrator | None = None,
               synthesizer: SpeechSynthesizer | None = None, storage: MediaStorage | None = None) -> FastAPI:
    settings = settings or get_settings()
    setup_logging(settings.LOG_LEVEL)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        database.configure(settings.DATABASE_URL)
        database.check_connection()
        state = app.state
        with database.session_factory()() as session:
            interrupted = repository.recover_interrupted(session)
            uploads = repository.recover_uploads(session, lambda pid: state.storage.exists(pid, MediaKind.video))
            session.commit()
        if interrupted or uploads:
            logger.warning("boot_recovery jobs_interrupted=%s uploads_recovered=%s", interrupted, uploads)
        state.jobs = JobRunner(settings, state.storage, state.narrator, state.synthesizer)
        state.jobs.cleanup_once()
        state.jobs.start_periodic_cleanup()
        logger.info("app_started env=%s", settings.APP_ENV)
        try:
            yield
        finally:
            state.jobs.shutdown()
            database.get_engine().dispose()
            logger.info("app_stopped")

    app = FastAPI(
        title="Nocturne API",
        version="1.0.0",
        summary="Backend do portfólio Nocturne: projetos, vídeos e apresentação técnica por IA.",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.storage = storage or LocalMediaStorage(settings.STORAGE_ROOT)
    app.state.narrator = narrator or _default_narrator(settings)
    app.state.synthesizer = synthesizer or _default_synthesizer(settings)
    app.state.login_limiter = LoginRateLimiter(settings.LOGIN_MAX_ATTEMPTS, settings.LOGIN_LOCKOUT_MINUTES)

    register_exception_handlers(app)
    app.middleware("http")(request_context_middleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Content-Range", "Accept-Ranges", "Location", "X-Request-ID"],
    )

    @app.get("/health", tags=["health"], summary="Saúde do processo (deep=1 exige token)")
    def health(request: Request, deep: bool = Query(default=False)):
        if not deep:
            return {"status": "ok"}
        with database.session_factory()() as session:
            get_current_user(request, session, None)
        checks = {}
        try:
            with database.get_engine().connect() as conn:
                conn.execute(text("SELECT 1"))
            checks["database"] = "ok"
        except Exception:
            checks["database"] = "error"
        checks["storage"] = "ok" if settings.STORAGE_ROOT.is_dir() else "error"
        try:
            app.state.narrator.health_check()  # só configuração; não chama o Gemini
            checks["ai"] = "ok"
        except NarratorNotConfigured:
            checks["ai"] = "not_configured"
        checks["tts"] = "ok" if app.state.synthesizer.available() else "unavailable"
        return {"status": "ok" if checks["database"] == "ok" else "degraded", "checks": checks}

    app.include_router(auth_router)
    app.include_router(projects_router)
    app.include_router(media_router)
    app.include_router(experiences_router)
    app.include_router(certifications_router)
    return app


# `uvicorn app.main:app` — criado só quando importado pelo servidor.
def __getattr__(name):
    if name == "app":
        global app
        app = create_app()
        return app
    raise AttributeError(name)
