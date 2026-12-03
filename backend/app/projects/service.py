"""Regras de negócio de projetos: estados, publicação, upload de vídeo e disparo dos jobs de IA."""

import logging
import re
import uuid
from pathlib import Path

from fastapi import Request
from python_multipart.multipart import MultipartParser, parse_options_header
from sqlalchemy import func
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import MULTIPART_MARGIN_BYTES
from app.core.exceptions import AppError
from app.integrations.ai import media_processor, narration
from app.integrations.ai.base import NarratorNotConfigured
from app.integrations.ai.media_processor import MediaError
from app.integrations.storage.base import MediaKind
from app.projects import repository
from app.projects.models import Project
from app.projects.schemas import (
    ALLOWED_ICONS,
    DEFAULT_ICON,
    DESCRIPTION_MAX,
    PUBLISH_DESCRIPTION_MIN,
    PUBLISH_TECHNOLOGIES_MIN,
    TECHNOLOGIES_MAX,
    TITLE_MAX,
    TITLE_MIN,
    ProjectCreate,
    ProjectUpdate,
)

logger = logging.getLogger("nocturne.projects")


def not_found() -> AppError:
    return AppError("PROJECT_NOT_FOUND", 404, "Projeto não encontrado.")


def parse_id(raw: str) -> uuid.UUID:
    try:
        return uuid.UUID(raw)
    except ValueError:
        raise not_found() from None


def get_or_404(db: Session, project_id: uuid.UUID) -> Project:
    project = repository.get(db, project_id)
    if project is None:
        raise not_found()
    return project


def _busy(project: Project) -> AppError | None:
    if project.upload_status == "uploading":
        return AppError("UPLOAD_IN_PROGRESS", 409, "Há um envio de vídeo em andamento neste projeto.")
    if project.narration_status == "processing":
        return AppError("NARRATION_IN_PROGRESS", 409, "A narração deste projeto está sendo gerada.")
    if project.audio_status == "processing":
        return AppError("AUDIO_IN_PROGRESS", 409, "O áudio deste projeto está sendo gerado.")
    return None


def refresh_stale(db: Session, settings, project_id: uuid.UUID) -> None:
    """Aplica o watchdog de timeout antes de qualquer operação que dependa dos estados."""
    if repository.expire_stale(db, settings.AI_JOB_TIMEOUT_SECONDS, project_id):
        db.commit()
        logger.warning("job_timeout project_id=%s", project_id)


# --- CRUD ------------------------------------------------------------------------------------

def create_project(db: Session, data: ProjectCreate) -> Project:
    project = repository.create(
        db, title=data.title, description=data.description, technologies=data.technologies,
        icon=data.icon or DEFAULT_ICON, ai_context=data.ai_context, technical_spec=data.technical_spec,
        status="draft", upload_status="empty", narration_status="pending", audio_status="none",
    )
    logger.info("project_created project_id=%s", project.id)
    return project


def update_project(db: Session, settings, project_id: uuid.UUID, data: ProjectUpdate) -> Project:
    project = get_or_404(db, project_id)
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    changes = data.model_dump(exclude_unset=True)
    if not changes:
        return project

    if "narration_text" in changes and project.narration_status == "processing":
        raise AppError("NARRATION_IN_PROGRESS", 409, "Aguarde a geração terminar para editar o texto.")
    if "narration_text" in changes and project.narration_approved is not None:
        # Fonte única: com narração aprovada, o texto corrido deriva dos trechos (FR-041).
        raise AppError("NARRATION_SEGMENTED", 409, "A narração é editada por segmentos.")

    if project.status == "published":
        # Projeto publicado continua obedecendo às exigências de publicação (D-13, P-08).
        details = []
        if "description" in changes and len(changes["description"]) < PUBLISH_DESCRIPTION_MIN:
            details.append({"field": "description", "issue": "obrigatório em projeto publicado"})
        if "technologies" in changes and len(changes["technologies"]) < PUBLISH_TECHNOLOGIES_MIN:
            details.append({"field": "technologies", "issue": "ao menos 1 tecnologia em projeto publicado"})
        if "narration_text" in changes and not (changes["narration_text"] or "").strip():
            details.append({"field": "narration_text", "issue": "obrigatório em projeto publicado"})
        if details:
            raise AppError("VALIDATION_ERROR", 422, "O projeto publicado não pode ficar incompleto.", details)

    if "narration_text" in changes and changes["narration_text"] != project.narration_text \
            and project.audio_status == "completed":
        changes["audio_status"] = "outdated"

    repository.update_fields(db, project_id, **changes)
    logger.info("project_updated project_id=%s fields=%s", project_id, ",".join(sorted(changes)))
    return get_or_404(db, project_id)


_OPEN_POINTS = re.compile(r"(?ims)^#{1,6}\s*pontos a confirmar\s*$(.*?)(?=^#{1,6}\s|\Z)")


def has_open_points(markdown: str | None) -> bool:
    match = _OPEN_POINTS.search(markdown or "")
    if not match:
        return False
    lines = [line.strip(" -*\t") for line in match.group(1).splitlines() if line.strip()]
    return any(line and not line.lower().startswith("nenhum ponto pendente") for line in lines)


def publish_project(db: Session, settings, storage, project_id: uuid.UUID) -> tuple[Project, list[str]]:
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    if project.status == "published":
        raise AppError("ALREADY_PUBLISHED", 409, "O projeto já está publicado.")
    busy = _busy(project)
    if busy:
        raise AppError("JOB_IN_PROGRESS", 409, busy.message)

    details = []
    if not (TITLE_MIN <= len(project.title or "") <= TITLE_MAX):
        details.append({"field": "title", "issue": f"precisa ter de {TITLE_MIN} a {TITLE_MAX} caracteres"})
    if not (PUBLISH_DESCRIPTION_MIN <= len(project.description or "") <= DESCRIPTION_MAX):
        details.append({"field": "description", "issue": f"precisa ter de 1 a {DESCRIPTION_MAX} caracteres"})
    if not (PUBLISH_TECHNOLOGIES_MIN <= len(project.technologies or []) <= TECHNOLOGIES_MAX):
        details.append({"field": "technologies", "issue": f"informe de 1 a {TECHNOLOGIES_MAX} tecnologias"})
    if project.icon not in ALLOWED_ICONS:
        details.append({"field": "icon", "issue": "ícone fora da lista permitida"})
    if project.upload_status != "ready" or not project.video_path or not storage.exists(project.id, MediaKind.video):
        details.append({"field": "video", "issue": "envie um vídeo válido antes de publicar"})
    if not (project.narration_text or "").strip():
        details.append({"field": "narration_text", "issue": "gere ou escreva a apresentação técnica"})
    if details:
        raise AppError("PUBLISH_VALIDATION_FAILED", 422, "O projeto ainda não pode ser publicado.", details)

    warnings = ["NARRATION_HAS_OPEN_POINTS"] if has_open_points(project.narration_text) else []
    repository.update_fields(db, project_id, status="published", published_at=func.now())
    logger.info("project_published project_id=%s", project_id)
    return get_or_404(db, project_id), warnings


def unpublish_project(db: Session, project_id: uuid.UUID) -> Project:
    project = get_or_404(db, project_id)
    if project.status != "published":
        return project
    repository.update_fields(db, project_id, status="draft", published_at=None)
    logger.info("project_unpublished project_id=%s", project_id)
    return get_or_404(db, project_id)


def delete_project(db: Session, settings, storage, project_id: uuid.UUID) -> None:
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    busy = _busy(project)
    if busy:
        if busy.code == "UPLOAD_IN_PROGRESS":
            raise busy
        raise AppError("JOB_IN_PROGRESS", 409, busy.message)
    repository.delete(db, project_id)
    db.commit()
    try:
        storage.delete_project(project_id)
    except OSError:
        logger.warning("orphan_media_dir project_id=%s", project_id)
    logger.info("project_deleted project_id=%s", project_id)


# --- Upload de vídeo -------------------------------------------------------------------------

_SAFE_NAME = re.compile(r"[^A-Za-z0-9._ -]+")


def sanitize_filename(name: str) -> str:
    name = Path(name.replace("\\", "/")).name
    return (_SAFE_NAME.sub("_", name).strip() or "video.mp4")[:255]


class _UploadSink:
    """Recebe o multipart em streaming, grava a parte "file" no temporário e conta os bytes."""

    def __init__(self, temp_file: Path, max_file_bytes: int) -> None:
        self.temp_file = temp_file
        self.max_file_bytes = max_file_bytes
        self.file_bytes = 0
        self.filename: str | None = None
        self.content_type: str | None = None
        self._fh = None
        self._header_field = b""
        self._header_value = b""
        self._headers: dict[bytes, bytes] = {}
        self._current_is_file = False
        self.found_file = False
        self.error: AppError | None = None

    def callbacks(self) -> dict:
        return {
            "on_part_begin": self._part_begin,
            "on_header_field": lambda d, s, e: self._append("_header_field", d[s:e]),
            "on_header_value": lambda d, s, e: self._append("_header_value", d[s:e]),
            "on_header_end": self._header_end,
            "on_headers_finished": self._headers_finished,
            "on_part_data": self._part_data,
            "on_part_end": self._part_end,
        }

    def _append(self, attr: str, data: bytes) -> None:
        setattr(self, attr, getattr(self, attr) + data)

    def _part_begin(self) -> None:
        self._headers, self._header_field, self._header_value = {}, b"", b""
        self._current_is_file = False

    def _header_end(self) -> None:
        self._headers[self._header_field.lower()] = self._header_value
        self._header_field, self._header_value = b"", b""

    def _headers_finished(self) -> None:
        _, params = parse_options_header(self._headers.get(b"content-disposition", b""))
        if params.get(b"name") != b"file" or b"filename" not in params:
            return
        if self.found_file:
            self.error = AppError("VALIDATION_ERROR", 422, "Envie um único arquivo no campo 'file'.")
            raise _Abort()
        self.found_file = True
        self._current_is_file = True
        self.filename = params[b"filename"].decode("utf-8", "replace")
        self.content_type = self._headers.get(b"content-type", b"").decode("latin-1").split(";")[0].strip().lower()
        if not self.filename.lower().endswith(".mp4") or self.content_type != "video/mp4":
            self.error = AppError("UNSUPPORTED_MEDIA", 415, "Formato não suportado. Envie um arquivo MP4.",
                                  [{"field": "file", "issue": "format"}])
            raise _Abort()
        self._fh = open(self.temp_file, "wb")

    def _part_data(self, data: bytes, start: int, end: int) -> None:
        if not self._current_is_file or self._fh is None:
            return
        self.file_bytes += end - start
        if self.file_bytes > self.max_file_bytes:
            self.error = _too_large(self.max_file_bytes)
            raise _Abort()
        self._fh.write(data[start:end])

    def _part_end(self) -> None:
        if self._current_is_file and self._fh is not None:
            self._fh.close()
            self._fh = None
        self._current_is_file = False

    def close(self) -> None:
        if self._fh is not None:
            self._fh.close()
            self._fh = None


class _Abort(Exception):
    pass


def _too_large(max_bytes: int) -> AppError:
    return AppError("VIDEO_TOO_LARGE", 413, f"O vídeo passa do limite de {max_bytes // (1024 * 1024)} MB.",
                    [{"field": "file", "issue": "size"}])


async def _receive_multipart(request: Request, temp_file: Path, max_file_bytes: int) -> _UploadSink:
    content_type = request.headers.get("content-type", "")
    ctype, params = parse_options_header(content_type)
    if ctype != b"multipart/form-data" or b"boundary" not in params:
        raise AppError("UNSUPPORTED_MEDIA", 415, "Envie o vídeo como multipart/form-data no campo 'file'.")
    sink = _UploadSink(temp_file, max_file_bytes)
    parser = MultipartParser(params[b"boundary"], sink.callbacks())
    max_body = max_file_bytes + MULTIPART_MARGIN_BYTES
    body_bytes = 0
    try:
        async for chunk in request.stream():
            body_bytes += len(chunk)
            if body_bytes > max_body:  # não confia no Content-Length
                raise AppError("VIDEO_TOO_LARGE", 413, _too_large(max_file_bytes).message,
                               [{"field": "file", "issue": "size"}])
            parser.write(chunk)
        parser.finalize()
    except _Abort:
        raise sink.error from None
    finally:
        sink.close()
    if not sink.found_file:
        raise AppError("VALIDATION_ERROR", 422, "Arquivo ausente: envie o vídeo no campo 'file'.",
                       [{"field": "file", "issue": "obrigatório"}])
    return sink


def _process_video(db: Session, settings, storage, project_id: uuid.UUID, temp_file: Path,
                   sink: _UploadSink) -> None:
    if not media_processor.has_mp4_signature(temp_file):
        raise MediaError("UNSUPPORTED_MEDIA", "Formato não suportado. Envie um arquivo MP4.", "format")
    info = media_processor.probe(temp_file, settings.FFPROBE_BIN, settings.MAX_VIDEO_DURATION_SECONDS)
    faststart_file, thumb_file = storage.temp_path(".mp4"), storage.temp_path(".webp")
    try:
        video_file = media_processor.ensure_faststart(temp_file, settings.FFMPEG_BIN, faststart_file)
        media_processor.make_thumbnail(video_file, info.duration, settings.FFMPEG_BIN, thumb_file)
        size = video_file.stat().st_size
        video_rel = storage.save_from_temp(project_id, MediaKind.video, video_file)
        thumb_rel = storage.save_from_temp(project_id, MediaKind.thumbnail, thumb_file)
    finally:
        faststart_file.unlink(missing_ok=True)
        thumb_file.unlink(missing_ok=True)
    repository.update_fields(
        db, project_id, video_path=video_rel, thumbnail_path=thumb_rel,
        duration_seconds=max(1, round(info.duration)), video_size_bytes=size,
        video_original_filename=sanitize_filename(sink.filename or "video.mp4"), upload_status="ready",
    )
    db.commit()


async def upload_video(request: Request, db: Session, settings, storage, project_id: uuid.UUID) -> Project:
    await run_in_threadpool(get_or_404, db, project_id)
    max_file = settings.max_video_bytes
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > max_file + MULTIPART_MARGIN_BYTES:
        raise _too_large(max_file)

    await run_in_threadpool(refresh_stale, db, settings, project_id)
    claimed = await run_in_threadpool(repository.claim_upload, db, project_id)
    await run_in_threadpool(db.commit)
    if not claimed:
        project = await run_in_threadpool(get_or_404, db, project_id)
        busy = _busy(project) or AppError("JOB_IN_PROGRESS", 409, "Há um processamento em andamento.")
        raise busy if busy.code == "UPLOAD_IN_PROGRESS" else AppError("JOB_IN_PROGRESS", 409, busy.message)

    logger.info("video_upload_started project_id=%s", project_id)
    temp_file = storage.temp_path(".part")
    try:
        sink = await _receive_multipart(request, temp_file, max_file)
        await run_in_threadpool(_process_video, db, settings, storage, project_id, temp_file, sink)
    except (AppError, MediaError, OSError) as exc:
        await run_in_threadpool(_upload_failed, db, project_id)
        logger.warning("video_upload_failed project_id=%s reason=%s", project_id,
                       getattr(exc, "code", type(exc).__name__))
        if isinstance(exc, MediaError):
            status = {"UNSUPPORTED_MEDIA": 415, "VIDEO_TOO_LONG": 422}.get(exc.code, 422)
            raise AppError(exc.code, status, exc.message,
                           [{"field": "file", "issue": exc.issue}] if exc.issue else None) from None
        if isinstance(exc, OSError):
            raise AppError("VIDEO_INVALID", 422, "Não foi possível gravar o vídeo.") from None
        raise
    except BaseException:
        await run_in_threadpool(_upload_failed, db, project_id)
        raise
    finally:
        temp_file.unlink(missing_ok=True)
    logger.info("video_upload_completed project_id=%s", project_id)
    return await run_in_threadpool(get_or_404, db, project_id)


def _upload_failed(db: Session, project_id: uuid.UUID) -> None:
    db.rollback()
    repository.finish_upload_failed(db, project_id)
    db.commit()


# --- Narração e áudio ------------------------------------------------------------------------

def request_narration(db: Session, ctx, project_id: uuid.UUID, overwrite: bool) -> None:
    settings = ctx.settings
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    # 1) checagens que não alteram estado. Projeto publicado PODE gerar: a geração só escreve o
    #    rascunho; o visitante continua vendo a narração aprovada (feature 006).
    try:
        ctx.narrator.health_check()  # só configuração, sem rede; antes do claim e do limite diário
    except NarratorNotConfigured as exc:
        raise AppError("AI_NOT_CONFIGURED", 503, "A narração por IA não está configurada no servidor.",
                       [{"field": exc.item, "issue": "não configurado"}]) from None
    if project.upload_status != "ready" or not project.video_path:
        raise AppError("VIDEO_REQUIRED", 422, "Envie um vídeo válido antes de gerar a narração.")
    if project.narration_draft is not None and not overwrite:
        raise AppError("NARRATION_EXISTS", 409, "Já existe uma narração em revisão. Gerar de novo a substitui.")
    ctx.jobs.check_daily_limit()
    # 2) claim atômico
    started_at = repository.claim_narration(db, project_id)
    if started_at is None:
        db.rollback()
        project = get_or_404(db, project_id)
        busy = _busy(project)
        if busy and busy.code == "NARRATION_IN_PROGRESS":
            raise busy
        raise AppError("JOB_IN_PROGRESS", 409, busy.message if busy else "Há um processamento em andamento.")
    db.commit()
    ctx.jobs.submit_narration(project_id, started_at)


def save_draft(db: Session, settings, project_id: uuid.UUID, segments: list[dict]) -> Project:
    """Salva a edição (texto e horários) no rascunho. Nunca publica (contrato §3)."""
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    base = project.narration_draft or project.narration_approved
    if not base:
        raise AppError("NARRATION_DRAFT_REQUIRED", 422,
                       "Não há narração para editar ou aprovar. Gere uma narração primeiro.")
    issues = narration.validate_edit(base, segments)
    if any(i["field"] == "segments" for i in issues):
        raise AppError("NARRATION_SEGMENT_COUNT", 422,
                       "A edição não pode criar nem excluir segmentos. Para mudar a estrutura, gere de novo.", issues)
    if issues:
        raise AppError("VALIDATION_ERROR", 422, "Alguns trechos precisam de ajuste.", issues)
    repository.save_draft(db, project_id, narration.edited_document(base, segments))
    db.commit()
    logger.info("narration_draft_saved project_id=%s segments=%s", project_id, len(segments))
    return get_or_404(db, project_id)


def approve_narration(db: Session, settings, project_id: uuid.UUID) -> Project:
    """Aprovada = rascunho; o texto corrido público passa a ser a junção dos trechos (contrato §4)."""
    refresh_stale(db, settings, project_id)
    project = get_or_404(db, project_id)
    if project.narration_draft is None:
        raise AppError("NARRATION_DRAFT_REQUIRED", 422,
                       "Não há narração para editar ou aprovar. Gere uma narração primeiro.")
    if project.narration_status == "processing":
        raise AppError("NARRATION_IN_PROGRESS", 409, "Aguarde a geração terminar para aprovar.")
    if not repository.approve_narration(db, project_id, narration.assemble_text(project.narration_draft)):
        db.rollback()
        raise AppError("NARRATION_IN_PROGRESS", 409, "Aguarde a geração terminar para aprovar.")
    db.commit()
    logger.info("narration_approved project_id=%s published=%s", project_id, project.status == "published")
    return get_or_404(db, project_id)


def request_audio(db: Session, ctx, project_id: uuid.UUID) -> None:
    refresh_stale(db, ctx.settings, project_id)
    project = get_or_404(db, project_id)
    if not (project.narration_text or "").strip():
        raise AppError("NARRATION_TEXT_REQUIRED", 422, "Gere ou escreva a apresentação antes do áudio.")
    if not ctx.synthesizer.available():
        raise AppError("TTS_UNAVAILABLE", 503, "A geração de voz não está disponível.")
    ctx.jobs.check_daily_limit()
    started_at = repository.claim_audio(db, project_id)
    if started_at is None:
        db.rollback()
        project = get_or_404(db, project_id)
        busy = _busy(project)
        if busy and busy.code in ("AUDIO_IN_PROGRESS", "NARRATION_IN_PROGRESS"):
            raise busy
        raise AppError("JOB_IN_PROGRESS", 409, busy.message if busy else "Há um processamento em andamento.")
    db.commit()
    ctx.jobs.submit_audio(project_id, started_at)


def narration_state(db: Session, settings, project_id: uuid.UUID) -> Project:
    get_or_404(db, project_id)
    refresh_stale(db, settings, project_id)
    return get_or_404(db, project_id)
