"""Narração segmentada do Gemini: rascunho, aprovada, etapa e métricas (feature 006, data-model §2).

Só ADD COLUMN IF NOT EXISTS e um CHECK. Nenhuma tabela é criada ou removida, e nenhuma coluna existente
muda. O downgrade remove apenas o que esta migração criou.

Revision ID: 0003_gemini_narration
Revises: 0002_job_control
Create Date: 2026-12-02
"""
from alembic import op

revision = "0003_gemini_narration"
down_revision = "0002_job_control"
branch_labels = None
depends_on = None

NEW_COLUMNS = [
    ("narration_draft", "JSONB"),
    ("narration_draft_updated_at", "TIMESTAMPTZ"),
    ("narration_approved", "JSONB"),
    ("narration_approved_at", "TIMESTAMPTZ"),
    ("narration_stage", "VARCHAR(30)"),
    ("narration_model", "VARCHAR(60)"),
    ("narration_elapsed_ms", "INTEGER"),
    ("narration_input_tokens", "INTEGER"),
    ("narration_output_tokens", "INTEGER"),
]

STAGES = ("validating_video", "uploading", "processing_remote", "generating", "validating_response", "saving")
CHECKS = {
    "projects_narration_stage_check":
        "narration_stage IS NULL OR narration_stage IN (" + ", ".join(f"'{s}'" for s in STAGES) + ")",
    "projects_narration_elapsed_ms_check": "narration_elapsed_ms IS NULL OR narration_elapsed_ms >= 0",
}


def upgrade() -> None:
    for name, ddl in NEW_COLUMNS:
        op.execute(f"ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS {name} {ddl}")
    for name, condition in CHECKS.items():
        op.execute(
            f"DO $$ BEGIN "
            f"IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '{name}' "
            f"AND conrelid = 'public.projects'::regclass) THEN "
            f"ALTER TABLE public.projects ADD CONSTRAINT {name} CHECK ({condition}); "
            f"END IF; END $$;"
        )


def downgrade() -> None:
    for name in CHECKS:
        op.execute(f"ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS {name}")
    for name, _ in reversed(NEW_COLUMNS):
        op.execute(f"ALTER TABLE public.projects DROP COLUMN IF EXISTS {name}")
