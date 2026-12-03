"""Execução dos jobs de IA em processo: 1 worker (serializa GPU/CPU), estado no banco.

Sem Redis/Celery (plan §1). Jobs não sobrevivem a reinício: o boot marca-os como INTERRUPTED.
"""

import logging
import shutil
import threading
import time
import uuid
from collections import deque
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import datetime

from app.core import database
from app.core.config import NARRATION_TEXT_MAX_CHARS
from app.core.exceptions import AppError
from app.integrations.ai import media_processor, prompts
from app.integrations.ai.base import (
    PresenterError,
    PresenterUnavailable,
    ProjectContext,
    SynthesisError,
    sanitize_output,
)
from app.integrations.ai.media_processor import MediaError
from app.integrations.ai.tts import markdown_to_speech_text
from app.integrations.storage.base import MediaKind
from app.projects import repository

logger = logging.getLogger("nocturne.jobs")

CLEANUP_INTERVAL_SECONDS = 6 * 3600
DAY_SECONDS = 24 * 3600


class JobRunner:
    def __init__(self, settings, storage, presenter, synthesizer, clock=time.monotonic) -> None:
        self.settings = settings
        self.storage = storage
        self.presenter = presenter
        self.synthesizer = synthesizer
        self.clock = clock
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="nocturne-job")
        self._history: deque[float] = deque()
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._cleanup_thread: threading.Thread | None = None

    # --- limite diário (memória; zera no reinício) ---
    def check_daily_limit(self) -> None:
        now = self.clock()
        with self._lock:
            while self._history and self._history[0] < now - DAY_SECONDS:
                self._history.popleft()
            if len(self._history) >= self.settings.AI_DAILY_LIMIT:
                raise AppError("AI_DAILY_LIMIT", 429, "Limite diário de gerações de IA atingido. Tente amanhã.")

    def _record(self) -> None:
        with self._lock:
            self._history.append(self.clock())

    # --- submissão ---
    def submit_narration(self, project_id: uuid.UUID, started_at: datetime) -> Future:
        self._record()
        return self._executor.submit(self.run_narration_job, project_id, started_at)

    def submit_audio(self, project_id: uuid.UUID, started_at: datetime) -> Future:
        self._record()
        return self._executor.submit(self.run_audio_job, project_id, started_at)

    # --- jobs ---
    def run_narration_job(self, project_id: uuid.UUID, started_at: datetime) -> None:
        begin = time.monotonic()
        logger.info("narration_started project_id=%s", project_id)
        work_dir = self.storage.temp_dir()
        session = database.session_factory()()
        try:
            project = repository.get(session, project_id)
            if project is None:
                return
            video = self.storage.path_for(project_id, MediaKind.video)
            frames = media_processor.extract_frames(
                video, float(project.duration_seconds or 1), work_dir, self.settings.FFMPEG_BIN,
                self.settings.AI_MAX_FRAMES,
            )
            context = ProjectContext(project.title, project.description, list(project.technologies or []),
                                     project.ai_context)
            text = sanitize_output(self.presenter.present(frames, context), NARRATION_TEXT_MAX_CHARS)
            if repository.complete_narration(session, project_id, started_at, text, prompts.PROMPT_VERSION):
                session.commit()
                logger.info("narration_completed project_id=%s seconds=%.1f", project_id, time.monotonic() - begin)
            else:
                session.rollback()
                logger.warning("narration_result_discarded project_id=%s (timeout ou job substituído)", project_id)
        except Exception as exc:
            session.rollback()
            code = _error_code(exc)
            if repository.fail_narration(session, project_id, started_at, code):
                session.commit()
            logger.warning("narration_failed project_id=%s code=%s seconds=%.1f", project_id, code,
                           time.monotonic() - begin)
        finally:
            session.close()
            shutil.rmtree(work_dir, ignore_errors=True)

    def run_audio_job(self, project_id: uuid.UUID, started_at: datetime) -> None:
        begin = time.monotonic()
        logger.info("audio_started project_id=%s", project_id)
        wav = self.storage.temp_path(".wav")
        mp3 = self.storage.temp_path(".mp3")
        session = database.session_factory()()
        try:
            project = repository.get(session, project_id)
            if project is None:
                return
            speech = markdown_to_speech_text(project.narration_text or "")
            self.synthesizer.synthesize(speech, wav)
            media_processor.wav_to_mp3(wav, mp3, self.settings.FFMPEG_BIN)
            relative = self.storage.save_from_temp(project_id, MediaKind.audio, mp3)
            if repository.complete_audio(session, project_id, started_at, relative):
                session.commit()
                logger.info("audio_completed project_id=%s seconds=%.1f", project_id, time.monotonic() - begin)
            else:
                session.rollback()
                logger.warning("audio_result_discarded project_id=%s", project_id)
        except Exception as exc:
            session.rollback()
            if repository.fail_audio(session, project_id, started_at, "TTS_FAILED"):
                session.commit()
            logger.warning("audio_failed project_id=%s type=%s", project_id, type(exc).__name__)
        finally:
            session.close()
            wav.unlink(missing_ok=True)
            mp3.unlink(missing_ok=True)

    # --- limpeza periódica ---
    def cleanup_once(self) -> dict[str, int]:
        session = database.session_factory()()
        try:
            return self.storage.cleanup(repository.all_ids(session))
        finally:
            session.close()

    def start_periodic_cleanup(self) -> None:
        def loop():
            while not self._stop.wait(CLEANUP_INTERVAL_SECONDS):
                try:
                    self.cleanup_once()
                except Exception as exc:  # nunca derruba o processo
                    logger.warning("periodic_cleanup_failed type=%s", type(exc).__name__)

        self._cleanup_thread = threading.Thread(target=loop, name="nocturne-cleanup", daemon=True)
        self._cleanup_thread.start()

    def shutdown(self) -> None:
        self._stop.set()
        self._executor.shutdown(wait=False, cancel_futures=True)


def _error_code(exc: Exception) -> str:
    if isinstance(exc, PresenterUnavailable):
        return "AI_UNAVAILABLE"
    if isinstance(exc, PresenterError):
        return exc.code
    if isinstance(exc, MediaError):
        return "VIDEO_UNREADABLE"
    if isinstance(exc, SynthesisError):
        return "TTS_FAILED"
    return "AI_UNAVAILABLE"
