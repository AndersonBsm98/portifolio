"""Schemas de entrada e saída de projetos (contrato §2) e limites da D-13."""

import re
import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from app.core.config import NARRATION_TEXT_MAX_CHARS

# Ícones de projeto: nomes do conjunto de ícones do protótipo (data-model §2.2).
ALLOWED_ICONS = ("layers", "network", "bar", "database", "cloud", "code", "parking", "book", "rocket", "film")
DEFAULT_ICON = "layers"

TITLE_MIN, TITLE_MAX = 3, 80
DESCRIPTION_MAX = 280
TECHNOLOGIES_MAX = 8
TECHNOLOGY_MAX_CHARS = 40
AI_CONTEXT_MAX = 5_000
TECHNICAL_SPEC_MAX = 50_000
# Exigências extras para publicar (D-13)
PUBLISH_DESCRIPTION_MIN = 1
PUBLISH_TECHNOLOGIES_MIN = 1

Icon = Literal["layers", "network", "bar", "database", "cloud", "code", "parking", "book", "rocket", "film"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=TITLE_MIN, max_length=TITLE_MAX)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=DESCRIPTION_MAX)]
Technology = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=TECHNOLOGY_MAX_CHARS)]

_HTML_TAG = re.compile(r"</?[a-zA-Z][^>]*>")
_MD_LINK = re.compile(r"\[[^\]]*\]\(\s*<?([^)\s>]+)")


def validate_markdown(value: str | None) -> str | None:
    """Markdown sem HTML bruto e com links só http(s)."""
    if value is None:
        return None
    if _HTML_TAG.search(value):
        raise ValueError("HTML bruto não é permitido")
    for url in _MD_LINK.findall(value):
        if not re.match(r"(?i)^https?://", url):
            raise ValueError("links só podem usar http:// ou https://")
    return value


def dedupe_technologies(values: list[str]) -> list[str]:
    seen, result = set(), []
    for item in values:
        key = item.casefold()
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result


class _ProjectFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @field_validator("technologies", check_fields=False)
    @classmethod
    def _dedupe(cls, value):
        return dedupe_technologies(value) if value is not None else value

    @field_validator("technical_spec", "narration_text", check_fields=False)
    @classmethod
    def _markdown(cls, value):
        return validate_markdown(value)


class ProjectCreate(_ProjectFields):
    title: Title
    description: Description = ""
    technologies: list[Technology] = Field(default_factory=list, max_length=TECHNOLOGIES_MAX)
    icon: Icon = DEFAULT_ICON
    ai_context: str | None = Field(default=None, max_length=AI_CONTEXT_MAX)
    technical_spec: str | None = Field(default=None, max_length=TECHNICAL_SPEC_MAX)


NULLABLE_ON_UPDATE = {"ai_context", "technical_spec", "narration_text"}


class ProjectUpdate(_ProjectFields):
    title: Title | None = None
    description: Description | None = None
    technologies: list[Technology] | None = Field(default=None, max_length=TECHNOLOGIES_MAX)
    icon: Icon | None = None
    ai_context: str | None = Field(default=None, max_length=AI_CONTEXT_MAX)
    technical_spec: str | None = Field(default=None, max_length=TECHNICAL_SPEC_MAX)
    narration_text: str | None = Field(default=None, max_length=NARRATION_TEXT_MAX_CHARS)

    @model_validator(mode="before")
    @classmethod
    def _null_only_where_allowed(cls, data):
        if isinstance(data, dict):
            for key, value in data.items():
                if value is None and key not in NULLABLE_ON_UPDATE and key in cls.model_fields:
                    raise ValueError(f"{key} não pode ser nulo")
        return data


class NarrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    overwrite: bool = False


# --- Narração segmentada (feature 006, contrato narration-api) -------------------------------

SEGMENT_TEXT_MAX = 600


class Segment(BaseModel):
    """Trecho com horários em segundos. As regras finas (ordem, duração, 1–600 caracteres, sem HTML)
    ficam em narration.validate_edit, que devolve `details` no formato `segments[i].campo`."""
    model_config = ConfigDict(extra="forbid")
    start: float
    end: float
    text: str = Field(max_length=SEGMENT_TEXT_MAX * 4)


class NarrationWarning(BaseModel):
    code: Literal["SPEECH_RATE_HIGH", "SPEECH_RATE_LOW", "LOW_COVERAGE", "REPETITION"]
    segment_index: int | None
    detail: str


class NarrationDoc(BaseModel):
    language: str
    duration_seconds: float
    segments: list[Segment]
    warnings: list[NarrationWarning] = []
    source: Literal["generated", "edited"]
    model: str | None = None
    generated_at: datetime | None = None


class NarrationMetrics(BaseModel):
    elapsed_ms: int | None
    input_tokens: int | None
    output_tokens: int | None


class DraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    segments: list[Segment] = Field(min_length=1)


class NarrationPublic(BaseModel):
    text: str | None
    audio_url: str | None
    segments: list[Segment] | None = None
    format: Literal["segments", "markdown"] = "markdown"


class ProjectPublic(BaseModel):
    id: uuid.UUID
    icon: str
    title: str
    description: str
    technologies: list[str]
    technical_spec: str | None
    duration_seconds: int | None
    video_url: str | None
    thumbnail_url: str | None
    narration: NarrationPublic | None
    published_at: datetime | None


class VideoInfo(BaseModel):
    url: str | None
    size_bytes: int | None
    original_filename: str | None


class ProjectPrivate(ProjectPublic):
    narration: NarrationPublic
    status: str
    upload_status: str
    ai_context: str | None
    video: VideoInfo | None
    narration_status: str
    narration_error: str | None
    narration_generated_at: datetime | None
    audio_status: str
    audio_error: str | None
    created_at: datetime
    updated_at: datetime


class PublishResponse(ProjectPrivate):
    warnings: list[str] = []


class JobAccepted(BaseModel):
    project_id: uuid.UUID
    job: Literal["narration", "audio"]
    status: str = "processing"
    status_url: str


class NarrationState(BaseModel):
    project_id: uuid.UUID
    narration_status: str
    narration_error: str | None
    narration_started_at: datetime | None
    narration_generated_at: datetime | None
    prompt_version: str | None
    text: str | None
    audio_status: str
    audio_error: str | None
    audio_url: str | None
    # feature 006 (aditivos)
    narration_error_message: str | None = None
    narration_stage: str | None = None
    model: str | None = None
    metrics: NarrationMetrics | None = None
    draft: NarrationDoc | None = None
    draft_updated_at: datetime | None = None
    approved: NarrationDoc | None = None
    approved_at: datetime | None = None
