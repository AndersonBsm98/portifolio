"""Chamadas REAIS ao Gemini (feature 006, T035). Fora da suíte padrão: só com `-m gemini_live`.

Rodar uma vez:  .\\.venv\\Scripts\\python -m pytest tests/live -m gemini_live -s
Precisa de GEMINI_API_KEY (ou GOOGLE_API_STUDIO), GEMINI_FREE_TIER_CONFIRMED=true e
GEMINI_VIDEO_UPLOAD_AUTHORIZED=true no .env. Nunca imprime a chave.
"""

import time
import uuid
from pathlib import Path

import pytest

from app.core.config import Settings
from app.integrations.ai import media_processor
from app.integrations.ai.base import NarratorNotConfigured, ProjectContext
from app.integrations.ai.gemini import GeminiClient, GeminiNarrator, scrub
from app.integrations.ai.narration import validate_all

pytestmark = pytest.mark.gemini_live

PROJECT_ID = uuid.UUID("0e07309e-7a90-4c16-9d2a-59151ce67ae1")
VIDEO = Path(r"D:\portifolio\video\projects") / str(PROJECT_ID) / "video.mp4"


@pytest.fixture(scope="module")
def settings():
    s = Settings()
    try:
        GeminiNarrator(s).health_check()
    except NarratorNotConfigured as exc:
        pytest.skip(f"Gemini não configurado: {exc.item}")
    return s


def test_connection(settings):
    from google.genai import types

    client = GeminiClient(settings)
    begin = time.monotonic()
    generation = client.generate(["Responda apenas: ok"], types.GenerateContentConfig(max_output_tokens=16))
    print(f"\n[conexão] modelo={generation.model} finish={generation.finish_reason} "
          f"tempo={time.monotonic() - begin:.1f}s resposta={scrub(generation.text.strip()[:40])!r}")
    assert generation.text.strip()


def test_narrate_reference_video(settings):
    if not VIDEO.is_file():
        pytest.skip(f"vídeo de referência ausente: {VIDEO}")
    info = media_processor.probe(VIDEO, settings.FFPROBE_BIN, settings.MAX_VIDEO_DURATION_SECONDS)
    context = ProjectContext(
        title="Midas Park",
        description="Aplicativo de gestão de estacionamento: entrada e saída de veículos, vagas e tarifas.",
        technologies=[],
        ai_context=None,
        technical_spec=None,
        duration_seconds=info.duration,
    )
    stages = []
    result = GeminiNarrator(settings).narrate(VIDEO, context, PROJECT_ID, stages.append)
    doc = result.document
    raw = {"duration_seconds": doc["duration_seconds"], "language": doc["language"],
           "segments": [{"start": f"{int(s['start'] // 60):02d}:{int(s['start'] % 60):02d}",
                         "end": f"{int(s['end'] // 60):02d}:{int(s['end'] % 60):02d}", "text": s["text"]}
                        for s in doc["segments"]]}
    status, _ = validate_all(raw, info.duration, None)
    print(f"\n[narração] modelo={result.model} etapas={stages} segmentos={len(doc['segments'])} "
          f"avisos={[w['code'] for w in doc['warnings']]} tokens_in={result.input_tokens} "
          f"tokens_out={result.output_tokens} tempo={result.elapsed_ms / 1000:.1f}s "
          f"arquivo_remoto_excluido={result.remote_file_deleted} validacao={status}")
    for s in doc["segments"]:
        print(f"  {s['start']:6.1f}–{s['end']:6.1f}  {s['text']}")
    assert status == "passed"
    assert result.remote_file_deleted is True
    assert stages[:2] == ["uploading", "processing_remote"]
