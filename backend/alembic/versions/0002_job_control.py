"""Controle de jobs, estado de upload, ícone e metadados do vídeo (data-model §2.2).

Só ADD COLUMN IF NOT EXISTS / constraints / índice. Nenhuma tabela é criada ou removida e os
limites da D-13 ficam na aplicação.

Ajustada ao schema real do Supabase verificado em 2026-11-28 (somente leitura):
- `narration_status` (coluna do briefing) NÃO existia: é criada aqui com o seu CHECK;
- `icon` e `upload_status` já existiam (criadas manualmente): `icon` é alinhada ao data-model
  (VARCHAR(30), padrão 'layers', NOT NULL); o CHECK de `upload_status` existente é reaproveitado.

Revision ID: 0002_job_control
Revises: 0001_baseline
Create Date: 2026-11-28
"""
from alembic import op

revision = "0002_job_control"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

# Colunas que o banco pode já ter (briefing ou criação manual): o downgrade NÃO as remove.
BASE_COLUMNS = [
    ("narration_status", "VARCHAR(20) NOT NULL DEFAULT 'pending'"),
    ("icon", "VARCHAR(30) NOT NULL DEFAULT 'layers'"),
    ("upload_status", "VARCHAR(20) NOT NULL DEFAULT 'empty'"),
]

# Colunas novas desta migração: o downgrade as remove.
NEW_COLUMNS = [
    ("narration_error", "VARCHAR(500)"),
    ("narration_started_at", "TIMESTAMPTZ"),
    ("narration_generated_at", "TIMESTAMPTZ"),
    ("narration_prompt_version", "VARCHAR(20)"),
    ("audio_status", "VARCHAR(20) NOT NULL DEFAULT 'none'"),
    ("audio_error", "VARCHAR(500)"),
    ("audio_started_at", "TIMESTAMPTZ"),
    ("video_size_bytes", "BIGINT"),
    ("video_original_filename", "VARCHAR(255)"),
]

CHECKS = {
    "projects_narration_status_check": "narration_status IN ('pending','processing','completed','failed')",
    "projects_upload_status_check": "upload_status IN ('empty','uploading','ready','failed')",
    "projects_audio_status_check": "audio_status IN ('none','processing','completed','failed','outdated')",
}
NEW_CHECKS = ("projects_narration_status_check", "projects_audio_status_check")


def upgrade() -> None:
    for name, ddl in BASE_COLUMNS + NEW_COLUMNS:
        op.execute(f"ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS {name} {ddl}")

    # icon pré-existente (VARCHAR(100), nulo, sem padrão) → data-model. Sem truncar: valores
    # acima de 30 caracteres fazem a migração falhar em vez de cortar dados.
    op.execute("UPDATE public.projects SET icon = 'layers' WHERE icon IS NULL")
    op.execute("ALTER TABLE public.projects ALTER COLUMN icon TYPE VARCHAR(30)")
    op.execute("ALTER TABLE public.projects ALTER COLUMN icon SET DEFAULT 'layers'")
    op.execute("ALTER TABLE public.projects ALTER COLUMN icon SET NOT NULL")
    op.execute("UPDATE public.projects SET upload_status = 'empty' WHERE upload_status IS NULL")
    op.execute("ALTER TABLE public.projects ALTER COLUMN upload_status SET DEFAULT 'empty'")
    op.execute("ALTER TABLE public.projects ALTER COLUMN upload_status SET NOT NULL")
    # Projetos que já tinham vídeo passam a ter upload_status coerente.
    op.execute("UPDATE public.projects SET upload_status = 'ready' "
               "WHERE video_path IS NOT NULL AND upload_status = 'empty'")

    for name, condition in CHECKS.items():
        op.execute(
            f"DO $$ BEGIN "
            f"IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '{name}' "
            f"AND conrelid = 'public.projects'::regclass) THEN "
            f"ALTER TABLE public.projects ADD CONSTRAINT {name} CHECK ({condition}); "
            f"END IF; END $$;"
        )
    op.execute("CREATE INDEX IF NOT EXISTS projects_status_published_at_idx "
               "ON public.projects (status, published_at DESC)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS public.projects_status_published_at_idx")
    for name in NEW_CHECKS:
        op.execute(f"ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS {name}")
    for name, _ in reversed(NEW_COLUMNS):
        op.execute(f"ALTER TABLE public.projects DROP COLUMN IF EXISTS {name}")
