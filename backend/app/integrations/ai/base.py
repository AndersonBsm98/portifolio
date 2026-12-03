"""Interfaces da IA: o narrador de vídeo (Gemini, feature 006) e a voz Piper da narração antiga."""

import uuid
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class ProjectContext:
    title: str
    description: str
    technologies: list[str] = field(default_factory=list)
    ai_context: str | None = None
    technical_spec: str | None = None
    duration_seconds: float | None = None


# --- Narrador (feature 006) ------------------------------------------------------------------

class NarratorNotConfigured(Exception):
    """Configuração incompleta; item ∈ {key, free_tier, upload_authorization, model}."""

    def __init__(self, item: str) -> None:
        super().__init__(item)
        self.item = item


class NarrationFailed(Exception):
    """Falha da geração com um código do contrato da API (§7)."""

    def __init__(self, code: str, detail: str | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.detail = detail


@dataclass
class NarrationResult:
    document: dict
    model: str
    input_tokens: int | None
    output_tokens: int | None
    elapsed_ms: int
    remote_file_deleted: bool


class Narrator(ABC):
    """Gera a narração segmentada a partir do vídeo real e do contexto do projeto."""

    @abstractmethod
    def health_check(self) -> None:
        """Só confere a configuração (sem rede). Levanta NarratorNotConfigured."""

    @abstractmethod
    def narrate(self, video_path: Path, context: ProjectContext, project_id: uuid.UUID,
                on_stage: Callable[[str], None]) -> NarrationResult: ...


# --- Voz Piper (só a narração antiga em Markdown) -------------------------------------------


class SynthesisError(Exception):
    pass


class SpeechSynthesizer(ABC):
    @abstractmethod
    def available(self) -> bool: ...

    @abstractmethod
    def synthesize(self, text: str, out_wav: Path) -> Path: ...
