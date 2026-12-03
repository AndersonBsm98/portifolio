"""Voz opcional da apresentação (Piper TTS como processo separado)."""

import re
import shutil
import subprocess
from pathlib import Path

from app.integrations.ai.base import SpeechSynthesizer, SynthesisError

_OPEN_POINTS = re.compile(r"(?ims)^#{1,6}\s*pontos a confirmar\s*$.*?(?=^#{1,6}\s|\Z)")


def markdown_to_speech_text(markdown: str) -> str:
    """Markdown → texto corrido para leitura em voz alta, sem a seção 'Pontos a confirmar'."""
    text = _OPEN_POINTS.sub("", markdown or "")
    text = re.sub(r"```.*?```", " ", text, flags=re.S)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"(?m)^#{1,6}\s*(.+)$", r"\1.", text)
    text = re.sub(r"(?m)^\s*[-*+]\s+", "", text)
    text = re.sub(r"(?m)^\s*\d+\.\s+", "", text)
    text = re.sub(r"[*_`>#]", "", text)
    paragraphs = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n", text)]
    return "\n\n".join(p for p in paragraphs if p)


class NullSynthesizer(SpeechSynthesizer):
    def available(self) -> bool:
        return False

    def synthesize(self, text: str, out_wav: Path) -> Path:
        raise SynthesisError("TTS desabilitado (TTS_PROVIDER=none)")


class PiperSynthesizer(SpeechSynthesizer):
    def __init__(self, binary: str, voice_model: str, timeout: int = 900) -> None:
        self.binary = binary
        self.voice_model = voice_model
        self.timeout = timeout

    def available(self) -> bool:
        return bool(self.voice_model) and Path(self.voice_model).is_file() and shutil.which(self.binary) is not None

    def synthesize(self, text: str, out_wav: Path) -> Path:
        if not text.strip():
            raise SynthesisError("texto vazio")
        try:
            result = subprocess.run(
                [self.binary, "--model", self.voice_model, "--output_file", str(out_wav)],
                input=text.encode("utf-8"), capture_output=True, timeout=self.timeout, check=False,
            )
        except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
            raise SynthesisError(type(exc).__name__) from None
        if result.returncode != 0 or not out_wav.is_file():
            raise SynthesisError("piper falhou")
        return out_wav
