"""Persistência de projetos, incluindo os claims atômicos dos jobs (data-model §3)."""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import case, func, select, update
from sqlalchemy.orm import Session

from app.projects.models import Project


def create(db: Session, **values) -> Project:
    project = Project(**values)
    db.add(project)
    db.flush()
    db.refresh(project)
    return project


def get(db: Session, project_id: uuid.UUID) -> Project | None:
    return db.get(Project, project_id, populate_existing=True)


def list_published(db: Session) -> list[Project]:
    return list(db.scalars(select(Project).where(Project.status == "published")
                           .order_by(Project.published_at.desc().nulls_last())))


def list_drafts(db: Session) -> list[Project]:
    return list(db.scalars(select(Project).where(Project.status == "draft").order_by(Project.updated_at.desc())))


def all_ids(db: Session) -> set[uuid.UUID]:
    return set(db.scalars(select(Project.id)))


def update_fields(db: Session, project_id: uuid.UUID, **values) -> None:
    db.execute(update(Project).where(Project.id == project_id).values(**values, updated_at=func.now()))


def delete(db: Session, project_id: uuid.UUID) -> None:
    project = db.get(Project, project_id)
    if project is not None:
        db.delete(project)
        db.flush()


# --- Upload ----------------------------------------------------------------------------------

def claim_upload(db: Session, project_id: uuid.UUID) -> bool:
    row = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.upload_status != "uploading",
               Project.narration_status != "processing", Project.audio_status != "processing")
        .values(upload_status="uploading", updated_at=func.now())
        .returning(Project.id)
    ).first()
    return row is not None


def finish_upload_failed(db: Session, project_id: uuid.UUID) -> None:
    """Falha: volta para ready se já havia vídeo válido, senão failed."""
    db.execute(
        update(Project).where(Project.id == project_id, Project.upload_status == "uploading")
        .values(upload_status=case((Project.video_path.is_not(None), "ready"), else_="failed"),
                updated_at=func.now())
    )


def recover_uploads(db: Session, video_exists) -> int:
    rows = db.execute(select(Project.id, Project.video_path).where(Project.upload_status == "uploading")).all()
    for project_id, video_path in rows:
        status = "ready" if video_path and video_exists(project_id) else "failed"
        update_fields(db, project_id, upload_status=status)
    return len(rows)


# --- Narração (texto) ------------------------------------------------------------------------

def claim_narration(db: Session, project_id: uuid.UUID) -> datetime | None:
    row = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_status != "processing",
               Project.audio_status != "processing", Project.upload_status != "uploading")
        .values(narration_status="processing", narration_started_at=func.now(), narration_error=None,
                updated_at=func.now())
        .returning(Project.narration_started_at)
    ).first()
    return row[0] if row else None


def release_narration_claim(db: Session, project_id: uuid.UUID, previous_status: str,
                            previous_error: str | None) -> None:
    db.execute(update(Project).where(Project.id == project_id, Project.narration_status == "processing")
               .values(narration_status=previous_status, narration_error=previous_error, updated_at=func.now()))


def complete_narration(db: Session, project_id: uuid.UUID, started_at: datetime, text: str,
                       prompt_version: str) -> bool:
    """Grava só se o job ainda for o mesmo e estiver em processing (descarta resultado atrasado)."""
    result = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_status == "processing",
               Project.narration_started_at == started_at)
        .values(narration_text=text, narration_status="completed", narration_error=None,
                narration_generated_at=func.now(), narration_prompt_version=prompt_version,
                audio_status=case((Project.audio_status == "completed", "outdated"), else_=Project.audio_status),
                updated_at=func.now())
    )
    return result.rowcount == 1


def fail_narration(db: Session, project_id: uuid.UUID, started_at: datetime | None, code: str) -> bool:
    conditions = [Project.id == project_id, Project.narration_status == "processing"]
    if started_at is not None:
        conditions.append(Project.narration_started_at == started_at)
    result = db.execute(update(Project).where(*conditions)
                        .values(narration_status="failed", narration_error=code, updated_at=func.now()))
    return result.rowcount == 1


# --- Áudio -----------------------------------------------------------------------------------

def claim_audio(db: Session, project_id: uuid.UUID) -> datetime | None:
    row = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.audio_status != "processing",
               Project.narration_status != "processing", Project.upload_status != "uploading")
        .values(audio_status="processing", audio_started_at=func.now(), audio_error=None, updated_at=func.now())
        .returning(Project.audio_started_at)
    ).first()
    return row[0] if row else None


def complete_audio(db: Session, project_id: uuid.UUID, started_at: datetime, narration_path: str) -> bool:
    result = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.audio_status == "processing", Project.audio_started_at == started_at)
        .values(audio_status="completed", audio_error=None, narration_path=narration_path, updated_at=func.now())
    )
    return result.rowcount == 1


def fail_audio(db: Session, project_id: uuid.UUID, started_at: datetime | None, code: str) -> bool:
    conditions = [Project.id == project_id, Project.audio_status == "processing"]
    if started_at is not None:
        conditions.append(Project.audio_started_at == started_at)
    result = db.execute(update(Project).where(*conditions)
                        .values(audio_status="failed", audio_error=code, updated_at=func.now()))
    return result.rowcount == 1


# --- Watchdog e recuperação ------------------------------------------------------------------

def expire_stale(db: Session, timeout_seconds: int, project_id: uuid.UUID | None = None) -> int:
    # Relógio do próprio banco (o mesmo que gravou *_started_at), não o da máquina do backend.
    limit = func.now() - timedelta(seconds=timeout_seconds)
    total = 0
    for status_col, started_col, error_col in (
        (Project.narration_status, Project.narration_started_at, "narration_error"),
        (Project.audio_status, Project.audio_started_at, "audio_error"),
    ):
        conditions = [status_col == "processing", started_col < limit]
        if project_id is not None:
            conditions.append(Project.id == project_id)
        result = db.execute(update(Project).where(*conditions)
                            .values({status_col.key: "failed", error_col: "TIMEOUT", "updated_at": func.now()}))
        total += result.rowcount
    return total


def recover_interrupted(db: Session) -> int:
    total = 0
    for status_col, error_col in ((Project.narration_status, "narration_error"),
                                  (Project.audio_status, "audio_error")):
        result = db.execute(update(Project).where(status_col == "processing")
                            .values({status_col.key: "failed", error_col: "INTERRUPTED", "updated_at": func.now()}))
        total += result.rowcount
    return total
