"""Interfaces da IA (apresentador técnico e voz) e validação comum da saída."""

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class ProjectContext:
    title: str
    description: str
    technologies: list[str] = field(default_factory=list)
    ai_context: str | None = None


class PresenterUnavailable(Exception):
    """O serviço de IA não está acessível (rede, modelo ausente)."""


class PresenterError(Exception):
    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code


class Presenter(ABC):
    """Gera a apresentação técnica em Markdown a partir dos frames e do contexto do proprietário."""

    @abstractmethod
    def health_check(self) -> None:
        """Levanta PresenterUnavailable se o serviço não puder atender."""

    @abstractmethod
    def present(self, frames: list[tuple[float, Path]], context: ProjectContext) -> str: ...


class SynthesisError(Exception):
    pass


class SpeechSynthesizer(ABC):
    @abstractmethod
    def available(self) -> bool: ...

    @abstractmethod
    def synthesize(self, text: str, out_wav: Path) -> Path: ...


_HTML_TAG = re.compile(r"</?[a-zA-Z][^>]*>")


def sanitize_output(text: str, max_chars: int) -> str:
    """Remove tags HTML e recusa saída vazia ou acima do limite único de narração."""
    cleaned = _HTML_TAG.sub("", text or "").strip()
    if not cleaned:
        raise PresenterError("INVALID_OUTPUT", "A IA devolveu um texto vazio.")
    if len(cleaned) > max_chars:
        raise PresenterError("INVALID_OUTPUT", f"A IA devolveu {len(cleaned)} caracteres (máximo {max_chars}).")
    return cleaned
