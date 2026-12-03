"""Teste A/B da narração (feature 006, T038): mesma geração sem (A) e com (B) direcionamento.

Uso (na pasta backend, com o venv ativo):
    python -m scripts.narration_ab --project <uuid> --direction-file <caminho>

- Lê o projeto do banco (DATABASE_URL do .env) e o vídeo pelo storage, nunca por um caminho informado.
- Roda o GeminiNarrator DUAS vezes e NÃO grava nada no projeto.
- Escreve specs/006-gemini-narration-integration/validation/ab-report.md.
- Recusa rodar sem GEMINI_FREE_TIER_CONFIRMED=true e GEMINI_VIDEO_UPLOAD_AUTHORIZED=true.
"""

from __future__ import annotations

import argparse
import sys
import unicodedata
import uuid
from datetime import UTC, datetime, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.core import database
from app.core.config import Settings
from app.integrations.ai import media_processor
from app.integrations.ai.base import (
    NarrationFailed,
    NarratorNotConfigured,
    ProjectContext,
)
from app.integrations.ai.gemini import GeminiNarrator
from app.integrations.ai.narration import fmt_clock
from app.integrations.storage.base import MediaKind
from app.integrations.storage.local import LocalMediaStorage
from app.projects import repository

REPORT = BACKEND_DIR.parent / "specs" / "006-gemini-narration-integration" / "validation" / "ab-report.md"
ITEMS_HEADING = "## Itens a verificar"


def fold(text: str) -> str:
    """Minúsculas e sem acentos, para comparar itens com o texto gerado."""
    normalized = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in normalized if not unicodedata.combining(c))


def read_direction(path: Path) -> tuple[str, list[str]]:
    """(direcionamento, itens verificáveis). Os itens ficam na seção '## Itens a verificar'."""
    raw = path.read_text(encoding="utf-8")
    if ITEMS_HEADING not in raw:
        return raw.strip(), []
    direction, items_block = raw.split(ITEMS_HEADING, 1)
    items = [line[2:].strip() for line in items_block.splitlines() if line.startswith("- ") and line[2:].strip()]
    return direction.strip(), items


def run(narrator: GeminiNarrator, video: Path, context: ProjectContext, project_id: uuid.UUID) -> dict:
    stages: list[str] = []
    try:
        result = narrator.narrate(video, context, project_id, stages.append)
    except NarrationFailed as exc:
        return {"ok": False, "code": exc.code, "stages": stages}
    return {"ok": True, "result": result, "stages": stages}


def section(name: str, outcome: dict) -> list[str]:
    lines = [f"## Teste {name}", ""]
    if not outcome["ok"]:
        return lines + [f"- **Falhou**: `{outcome['code']}` (etapas: {', '.join(outcome['stages'])})", ""]
    r = outcome["result"]
    doc = r.document
    lines += [
        f"- **Modelo**: `{r.model}`",
        f"- **Tempo**: {r.elapsed_ms / 1000:.1f} s · **Tokens**: entrada {r.input_tokens}, saída {r.output_tokens}",
        f"- **Validação bloqueante**: passou · **Arquivo remoto excluído**: {r.remote_file_deleted}",
        f"- **Avisos**: {', '.join(w['code'] for w in doc['warnings']) or 'nenhum'}",
        "",
        "| # | Início | Fim | Texto |",
        "|---|---|---|---|",
    ]
    for i, s in enumerate(doc["segments"], 1):
        lines.append(f"| {i} | {fmt_clock(s['start'])} | {fmt_clock(s['end'])} | {s['text'].replace('|', '/')} |")
    return lines + [""]


def text_of(outcome: dict) -> str:
    if not outcome["ok"]:
        return ""
    return fold(" ".join(s["text"] for s in outcome["result"].document["segments"]))


def main() -> int:
    parser = argparse.ArgumentParser(description="Teste A/B da narração do Gemini (sem gravar no projeto).")
    parser.add_argument("--project", required=True, type=uuid.UUID)
    parser.add_argument("--direction-file", required=True, type=Path)
    args = parser.parse_args()

    settings = Settings()
    narrator = GeminiNarrator(settings)
    try:
        narrator.health_check()
    except NarratorNotConfigured as exc:
        print(f"Recusado: configuração incompleta ({exc.item}). Confira o .env.", file=sys.stderr)
        return 2

    direction, items = read_direction(args.direction_file)
    database.configure(settings.DATABASE_URL)
    with database.session_factory()() as session:
        project = repository.get(session, args.project)
        if project is None:
            print("Projeto não encontrado.", file=sys.stderr)
            return 2
        title, description = project.title, project.description
        technologies, spec = list(project.technologies or []), project.technical_spec

    video = LocalMediaStorage(settings.STORAGE_ROOT).path_for(args.project, MediaKind.video)
    if not video.is_file():
        print("O projeto não tem vídeo no storage.", file=sys.stderr)
        return 2
    duration = media_processor.probe(video, settings.FFPROBE_BIN, settings.MAX_VIDEO_DURATION_SECONDS).duration

    base = dict(title=title, description=description, technologies=technologies, technical_spec=spec,
                duration_seconds=duration)
    print("Teste A (sem direcionamento)…")
    a = run(narrator, video, ProjectContext(ai_context="", **base), args.project)
    print("Teste B (com direcionamento)…")
    b = run(narrator, video, ProjectContext(ai_context=direction, **base), args.project)

    text_a, text_b = text_of(a), text_of(b)
    lines = [
        "# Relatório A/B da narração (feature 006, T040)",
        "",
        f"- **Gerado em**: {datetime.now(UTC).isoformat(timespec='seconds')}",
        f"- **Projeto**: `{args.project}` — {title}",
        f"- **Vídeo**: {fmt_clock(duration)} · **Nada foi gravado no projeto.**",
        "",
        "## Direcionamento usado no Teste B",
        "",
        "```text",
        direction,
        "```",
        "",
        *section("A — sem direcionamento", a),
        *section("B — com direcionamento", b),
        "## Itens a verificar",
        "",
        "| Item | Presente em A? | Presente em B? |",
        "|---|---|---|",
    ]
    for item in items:
        key = fold(item)
        lines.append(f"| {item} | {'sim' if key in text_a else 'não'} | {'sim' if key in text_b else 'não'} |")
    if not items:
        lines.append("| (nenhum item na seção '## Itens a verificar') | — | — |")
    lines += [
        "",
        "> A busca é literal (sem diferenciar maiúsculas e acentos). Um item ausente pode ter sido dito com outras",
        "> palavras: confira na avaliação humana.",
        "",
        "## Avaliação humana (proprietário)",
        "",
        "Notas de 1 a 5 (SC-003: todas ≥ 4; \"Não inventa\" = 5).",
        "",
        "| Critério | A | B |",
        "|---|---|---|",
        "| Explica o propósito e o funcionamento (não só cliques) | | |",
        "| Segue o direcionamento (só B) | — | |",
        "| Não inventa tecnologias, números ou funcionalidades | | |",
        "| Português natural e profissional | | |",
        "",
        "**Observações**:",
        "",
        "**Aprovado?** ( ) sim ( ) não",
        "",
    ]
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Relatório: {REPORT}")
    return 0 if a["ok"] and b["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
