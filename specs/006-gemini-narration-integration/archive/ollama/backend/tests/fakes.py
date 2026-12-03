"""Implementações falsas de IA e TTS para a suíte padrão (sem Ollama/Piper reais)."""

import subprocess
import threading
import time
from pathlib import Path

from app.integrations.ai.base import (
    Presenter,
    PresenterError,
    PresenterUnavailable,
    ProjectContext,
    SpeechSynthesizer,
    SynthesisError,
)

FAKE_MARKDOWN = """## Visão geral
Painel de ocupação de estacionamentos.

## Problema
Falta de visibilidade da lotação.

## Como funciona
Sensores alimentam um pipeline.

## Tecnologias
Airflow, Postgres.

## Decisões de engenharia
Modelo dimensional.

## Destaques
Alertas por setor.

## Pontos a confirmar
- Nenhum ponto pendente.
"""


class FakePresenter(Presenter):
    """mode: ok | fail | unavailable | invalid | slow"""

    def __init__(self, mode: str = "ok", text: str = FAKE_MARKDOWN, delay: float = 0.0) -> None:
        self.mode = mode
        self.text = text
        self.delay = delay
        self.contexts: list[ProjectContext] = []
        self.frames_seen: list[int] = []
        self.release = threading.Event()
        self.release.set()

    def health_check(self) -> None:
        if self.mode == "unavailable":
            raise PresenterUnavailable("fake indisponível")

    def present(self, frames, context: ProjectContext) -> str:
        self.contexts.append(context)
        self.frames_seen.append(len(frames))
        self.release.wait(timeout=10)
        if self.delay:
            time.sleep(self.delay)
        if self.mode == "fail":
            raise PresenterUnavailable("fake falhou")
        if self.mode == "invalid":
            raise PresenterError("INVALID_OUTPUT", "saída inválida")
        return self.text


class FakeSynthesizer(SpeechSynthesizer):
    """mode: ok | fail | unavailable"""

    def __init__(self, mode: str = "ok", ffmpeg: str = "ffmpeg") -> None:
        self.mode = mode
        self.ffmpeg = ffmpeg
        self.texts: list[str] = []

    def available(self) -> bool:
        return self.mode != "unavailable"

    def synthesize(self, text: str, out_wav: Path) -> Path:
        self.texts.append(text)
        if self.mode == "fail":
            raise SynthesisError("fake falhou")
        subprocess.run([self.ffmpeg, "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
                        str(out_wav)], check=True, capture_output=True)
        return out_wav
