"""Persistência de projetos, incluindo os claims atômicos dos jobs (data-model §3)."""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import case, func, or_, select, update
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
                narration_stage="validating_video", narration_model=None, narration_elapsed_ms=None,
                narration_input_tokens=None, narration_output_tokens=None, updated_at=func.now())
        .returning(Project.narration_started_at)
    ).first()
    return row[0] if row else None


def release_narration_claim(db: Session, project_id: uuid.UUID, previous_status: str,
                            previous_error: str | None) -> None:
    db.execute(update(Project).where(Project.id == project_id, Project.narration_status == "processing")
               .values(narration_status=previous_status, narration_error=previous_error, narration_stage=None,
                       updated_at=func.now()))


def set_stage(db: Session, project_id: uuid.UUID, started_at: datetime, stage: str) -> bool:
    """Etapa atual da geração; só vale para o job corrente (mesmo narration_started_at)."""
    result = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_status == "processing",
               Project.narration_started_at == started_at)
        .values(narration_stage=stage)
    )
    return result.rowcount == 1


def complete_narration(db: Session, project_id: uuid.UUID, started_at: datetime, result,
                       prompt_version: str) -> bool:
    """Grava o RASCUNHO gerado (feature 006). Descarta o resultado se o job não for mais o corrente
    ou se o proprietário editou o rascunho depois que a geração começou (FR-013). Não toca na
    narração aprovada, no narration_text nem no áudio."""
    draft_untouched = or_(Project.narration_draft_updated_at.is_(None),
                          Project.narration_draft_updated_at < started_at)
    outcome = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_status == "processing",
               Project.narration_started_at == started_at, draft_untouched)
        .values(narration_draft=result.document, narration_draft_updated_at=func.now(),
                narration_model=result.model, narration_elapsed_ms=result.elapsed_ms,
                narration_input_tokens=result.input_tokens, narration_output_tokens=result.output_tokens,
                narration_status="completed", narration_error=None, narration_stage=None,
                narration_generated_at=func.now(), narration_prompt_version=prompt_version,
                updated_at=func.now())
    )
    return outcome.rowcount == 1


def complete_discarded(db: Session, project_id: uuid.UUID, started_at: datetime) -> bool:
    """Resultado descartado por edição concorrente: o job termina sem mudar o rascunho editado."""
    outcome = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_status == "processing",
               Project.narration_started_at == started_at)
        .values(narration_status="completed", narration_error=None, narration_stage=None, updated_at=func.now())
    )
    return outcome.rowcount == 1


def fail_narration(db: Session, project_id: uuid.UUID, started_at: datetime | None, code: str) -> bool:
    conditions = [Project.id == project_id, Project.narration_status == "processing"]
    if started_at is not None:
        conditions.append(Project.narration_started_at == started_at)
    result = db.execute(update(Project).where(*conditions)
                        .values(narration_status="failed", narration_error=code, narration_stage=None,
                                updated_at=func.now()))
    return result.rowcount == 1


# --- Revisão da narração segmentada (feature 006, US3) -------------------------------------

def save_draft(db: Session, project_id: uuid.UUID, doc: dict) -> None:
    db.execute(update(Project).where(Project.id == project_id)
               .values(narration_draft=doc, narration_draft_updated_at=func.now(), updated_at=func.now()))


def approve_narration(db: Session, project_id: uuid.UUID, text: str) -> bool:
    """Aprovada = rascunho atual (cópia feita pelo próprio banco), só fora de uma geração em curso."""
    outcome = db.execute(
        update(Project)
        .where(Project.id == project_id, Project.narration_draft.is_not(None),
               Project.narration_status != "processing")
        .values(narration_approved=Project.narration_draft, narration_approved_at=func.now(),
                narration_text=text, updated_at=func.now())
    )
    return outcome.rowcount == 1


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
        values = {status_col.key: "failed", error_col: "TIMEOUT", "updated_at": func.now()}
        if error_col == "narration_error":
            values["narration_stage"] = None
        result = db.execute(update(Project).where(*conditions).values(values))
        total += result.rowcount
    return total


def recover_interrupted(db: Session) -> int:
    total = 0
    for status_col, error_col in ((Project.narration_status, "narration_error"),
                                  (Project.audio_status, "audio_error")):
        values = {status_col.key: "failed", error_col: "INTERRUPTED", "updated_at": func.now()}
        if error_col == "narration_error":
            values["narration_stage"] = None
        result = db.execute(update(Project).where(status_col == "processing").values(values))
        total += result.rowcount
    return total
