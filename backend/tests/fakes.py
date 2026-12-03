"""Implementações falsas de IA e TTS para a suíte padrão (sem Gemini/Piper reais)."""

import subprocess
import threading
import time
from pathlib import Path

from app.integrations.ai.base import (
    NarrationFailed,
    NarrationResult,
    Narrator,
    NarratorNotConfigured,
    ProjectContext,
    SpeechSynthesizer,
    SynthesisError,
)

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


NARRATOR_STAGES = ("uploading", "processing_remote", "generating", "validating_response")


def fake_document(duration: float = 6.0, model: str = "gemini-3.5-flash-lite") -> dict:
    """Documento Narration válido de 3 trechos; o 1º é rápido demais (aviso SPEECH_RATE_HIGH)."""
    from app.integrations.ai.narration import compute_warnings

    doc = {
        "version": 1, "language": "pt-BR", "duration_seconds": duration, "source": "generated", "model": model,
        "generated_at": "2026-12-02T12:00:00+00:00", "warnings": [],
        "segments": [
            {"start": 0.0, "end": 1.0, "text": "Painel central de ocupação das vagas do estacionamento."},
            {"start": 1.0, "end": 3.5, "text": "Entradas e saídas ficam registradas por placa."},
            {"start": 3.5, "end": 6.0, "text": "As tarifas são calculadas automaticamente."},
        ],
    }
    doc["warnings"] = compute_warnings(doc)
    return doc


class FakeNarrator(Narrator):
    """mode: ok | fail:<CÓDIGO> | not_configured:<item> | invalid | slow"""

    def __init__(self, mode: str = "ok", delay: float = 0.0) -> None:
        self.mode = mode
        self.delay = delay
        self.contexts: list[ProjectContext] = []
        self.stages: list[str] = []
        self.videos: list[Path] = []
        self.calls = 0
        self.release = threading.Event()
        self.release.set()

    def health_check(self) -> None:
        if self.mode.startswith("not_configured:"):
            raise NarratorNotConfigured(self.mode.split(":", 1)[1])

    def narrate(self, video_path, context, project_id, on_stage) -> NarrationResult:
        self.calls += 1
        self.contexts.append(context)
        self.videos.append(Path(video_path))
        for stage in NARRATOR_STAGES:
            self.stages.append(stage)
            on_stage(stage)
        self.release.wait(timeout=10)
        if self.delay:
            time.sleep(self.delay)
        if self.mode.startswith("fail:"):
            raise NarrationFailed(self.mode.split(":", 1)[1], "falha simulada")
        if self.mode == "invalid":
            raise NarrationFailed("TIMESTAMPS_INCONSISTENT", "horários inválidos simulados")
        return NarrationResult(document=fake_document(float(context.duration_seconds or 6.0)),
                               model="gemini-3.5-flash-lite", input_tokens=1200, output_tokens=150,
                               elapsed_ms=1234, remote_file_deleted=True)
