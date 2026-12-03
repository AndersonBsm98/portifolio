"""Smoke test com Ollama real (manual): pytest -m ai_local

Requer AI_MODEL (variável de ambiente) disponível no Ollama local.
"""

import os
import shutil
from pathlib import Path

import pytest

from app.integrations.ai import media_processor
from app.integrations.ai.base import ProjectContext
from app.integrations.ai.local import OllamaPresenter
from app.integrations.ai.prompts import SECTIONS

pytestmark = pytest.mark.ai_local


def test_real_model_generates_all_sections(videos, tmp_path):
    model = os.environ.get("AI_MODEL")
    if not model:
        pytest.skip("defina AI_MODEL para rodar o smoke test real")
    presenter = OllamaPresenter(os.environ.get("AI_BASE_URL", "http://localhost:11434"), model,
                                int(os.environ.get("AI_NUM_CTX", "8192")), 3000)
    presenter.health_check()
    frames = media_processor.extract_frames(Path(videos["valid"]), 3.0, tmp_path, shutil.which("ffmpeg"), 6)
    markdown = presenter.present(frames[:3], ProjectContext("Teste", "Vídeo de barras coloridas", ["FFmpeg"],
                                                            "Descreva apenas o que é visível."))
    for section in SECTIONS:
        assert f"## {section}" in markdown
