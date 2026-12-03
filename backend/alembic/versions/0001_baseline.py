"""Baseline: tabelas criadas manualmente no Supabase.

Esta revisão NÃO executa DDL. Ela só marca o ponto de partida do histórico.
Uso no banco real (depois da verificação somente leitura):

    alembic -x db_url=<url do role de migração> stamp 0001_baseline

Revision ID: 0001_baseline
Revises:
Create Date: 2026-11-28
"""

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
