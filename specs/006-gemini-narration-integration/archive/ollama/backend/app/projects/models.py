"""Mapeamento ORM das duas tabelas existentes (private.users e public.projects).

As tabelas foram criadas manualmente no Supabase; este mapeamento NÃO as recria.
As 11 colunas adicionais entram pela migração 0002_job_control.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    __table_args__ = {"schema": "private"}

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


PROJECT_STATUS = ("draft", "published")
UPLOAD_STATUS = ("empty", "uploading", "ready", "failed")
NARRATION_STATUS = ("pending", "processing", "completed", "failed")
AUDIO_STATUS = ("none", "processing", "completed", "failed", "outdated")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint(_in("status", PROJECT_STATUS), name="projects_status_check"),
        CheckConstraint(_in("narration_status", NARRATION_STATUS), name="projects_narration_status_check"),
        CheckConstraint(_in("upload_status", UPLOAD_STATUS), name="projects_upload_status_check"),
        CheckConstraint(_in("audio_status", AUDIO_STATUS), name="projects_audio_status_check"),
        CheckConstraint("duration_seconds > 0", name="projects_duration_positive"),
        Index("projects_status_published_at_idx", "status", text("published_at DESC")),
        {"schema": "public"},
    )

    # Colunas do briefing (data-model §2.1)
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    technical_spec: Mapped[str | None] = mapped_column(Text)
    technologies: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, default=list, server_default=text("'{}'")
    )
    video_path: Mapped[str | None] = mapped_column(Text)
    narration_path: Mapped[str | None] = mapped_column(Text)
    narration_text: Mapped[str | None] = mapped_column(Text)
    narration_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending", server_default=text("'pending'")
    )
    ai_context: Mapped[str | None] = mapped_column(Text)
    thumbnail_path: Mapped[str | None] = mapped_column(Text)
    duration_seconds: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", server_default=text("'draft'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Colunas adicionais (data-model §2.2, migração 0002_job_control)
    icon: Mapped[str] = mapped_column(String(30), nullable=False, default="layers", server_default=text("'layers'"))
    upload_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="empty", server_default=text("'empty'")
    )
    narration_error: Mapped[str | None] = mapped_column(String(500))
    narration_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    narration_generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    narration_prompt_version: Mapped[str | None] = mapped_column(String(20))
    audio_status: Mapped[str] = mapped_column(String(20), nullable=False, default="none", server_default=text("'none'"))
    audio_error: Mapped[str | None] = mapped_column(String(500))
    audio_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    video_size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    video_original_filename: Mapped[str | None] = mapped_column(String(255))
