"""Comparação da narração em três condições (feature 008): A sem direcionamento, B e C com direcionamento.

Uso (na pasta backend, com o venv ativo):
    python -m scripts.narration_compare --project <uuid> --direction-b <arquivo> --direction-c <arquivo> \
        --label antes|depois [--force]

- Lê o projeto do banco e o vídeo pelo storage; NÃO grava nada no projeto.
- Escreve specs/008-video-explainer-narration/validation/{label}.md, com as condições embaralhadas (X, Y, Z),
  e {label}-gabarito.md, com a correspondência. Não sobrescreve sem --force.
- Saída: 0 se as três gerações passaram, 1 se alguma falhou, 2 se recusado.
"""

from __future__ import annotations

import argparse
import random
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.core import database
from app.core.config import Settings
from app.integrations.ai import media_processor, prompts
from app.integrations.ai.base import NarratorNotConfigured, ProjectContext
from app.integrations.ai.gemini import GeminiNarrator
from app.integrations.ai.narration import fmt_clock
from app.integrations.storage.base import MediaKind
from app.integrations.storage.local import LocalMediaStorage
from app.projects import repository
from scripts.narration_ab import fold, read_direction, run, section, text_of

VALIDATION_DIR = BACKEND_DIR.parent / "specs" / "008-video-explainer-narration" / "validation"
BLIND = ("X", "Y", "Z")
CONDITIONS = ("A", "B", "C")


def report_paths(folder: Path, label: str) -> tuple[Path, Path]:
    return folder / f"{label}.md", folder / f"{label}-gabarito.md"


def already_exists(folder: Path, label: str) -> list[Path]:
    return [p for p in report_paths(folder, label) if p.exists()]


def shuffle_conditions(rng: random.Random) -> dict[str, str]:
    """{X: condição, Y: condição, Z: condição}."""
    order = list(CONDITIONS)
    rng.shuffle(order)
    return dict(zip(BLIND, order))


def blind_report(label: str, header: str, mapping: dict[str, str], outcomes: dict[str, dict]) -> str:
    lines = [f"# Narração — {label} (feature 008)", "", header, "",
             "> As condições estão embaralhadas. Não abra o gabarito antes da avaliação.", ""]
    for blind in BLIND:
        lines += section(blind, outcomes[mapping[blind]])
    return "\n".join(lines)


def answer_key(label: str, mapping: dict[str, str], outcomes: dict[str, dict],
               directions: dict[str, tuple[str, list[str]]]) -> str:
    lines = [f"# Gabarito — {label} (feature 008)", "", "| Relatório | Condição |", "|---|---|"]
    lines += [f"| {blind} | {mapping[blind]} |" for blind in BLIND]
    lines.append("")
    for condition in CONDITIONS:
        direction, items = directions[condition]
        lines += [f"## Condição {condition}", "", "```text", direction or "(sem direcionamento)", "```", ""]
        text = text_of(outcomes[condition])
        lines += [f"- {item}: {'presente' if fold(item) in text else 'ausente'} (busca literal)" for item in items]
        lines.append("")
    return "\n".join(lines)


def exit_code(outcomes: dict[str, dict]) -> int:
    return 0 if all(o["ok"] for o in outcomes.values()) else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compara a narração em três condições (sem gravar no projeto).")
    parser.add_argument("--project", required=True, type=uuid.UUID)
    parser.add_argument("--direction-b", required=True, type=Path)
    parser.add_argument("--direction-c", required=True, type=Path)
    parser.add_argument("--label", required=True, choices=["antes", "depois"])
    parser.add_argument("--force", action="store_true", help="sobrescreve os relatórios existentes")
    args = parser.parse_args(argv)

    existing = already_exists(VALIDATION_DIR, args.label)
    if existing and not args.force:
        print(f"Recusado: já existe {existing[0].name}. Use --force para sobrescrever.", file=sys.stderr)
        return 2
    missing = [p for p in (args.direction_b, args.direction_c) if not p.is_file()]
    if missing:
        print(f"Recusado: direcionamento não encontrado ({missing[0]}).", file=sys.stderr)
        return 2
    directions = {"A": ("", []), "B": read_direction(args.direction_b), "C": read_direction(args.direction_c)}

    settings = Settings()
    narrator = GeminiNarrator(settings)
    try:
        narrator.health_check()
    except NarratorNotConfigured as exc:
        print(f"Recusado: configuração incompleta ({exc.item}). Confira o .env.", file=sys.stderr)
        return 2

    database.configure(settings.DATABASE_URL)
    with database.session_factory()() as session:
        project = repository.get(session, args.project)
        if project is None:
            print("Projeto não encontrado.", file=sys.stderr)
            return 2
        base = dict(title=project.title, description=project.description,
                    technologies=list(project.technologies or []), technical_spec=project.technical_spec)

    video = LocalMediaStorage(settings.STORAGE_ROOT).path_for(args.project, MediaKind.video)
    if not video.is_file():
        print("O projeto não tem vídeo no storage.", file=sys.stderr)
        return 2
    duration = media_processor.probe(video, settings.FFPROBE_BIN, settings.MAX_VIDEO_DURATION_SECONDS).duration

    outcomes = {}
    for condition in CONDITIONS:
        print(f"Condição {condition}…")
        context = ProjectContext(ai_context=directions[condition][0], duration_seconds=duration, **base)
        outcomes[condition] = run(narrator, video, context, args.project)
        if not outcomes[condition]["ok"]:
            print(f"  falhou: {outcomes[condition]['code']}")

    mapping = shuffle_conditions(random.Random())
    header = (f"- **Gerado em**: {datetime.now(UTC).isoformat(timespec='seconds')}\n"
              f"- **Projeto**: `{args.project}` · **Vídeo**: {fmt_clock(duration)} · "
              f"**Prompt**: `{prompts.NARRATION_PROMPT_VERSION}` · **Nada foi gravado no projeto.**")
    VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    report, key = report_paths(VALIDATION_DIR, args.label)
    report.write_text(blind_report(args.label, header, mapping, outcomes), encoding="utf-8")
    key.write_text(answer_key(args.label, mapping, outcomes, directions), encoding="utf-8")
    print(f"Relatório: {report}\nGabarito: {key}")
    return exit_code(outcomes)


if __name__ == "__main__":
    raise SystemExit(main())
