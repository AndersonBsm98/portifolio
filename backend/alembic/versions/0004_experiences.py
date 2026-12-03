"""Trajetória editável: cria public.experiences e copia o conteúdo que estava nos JSON do frontend.

Segurança igual à de public.projects (001/data-model §4): RLS ligado, nada para anon/authenticated e
acesso só do role nocturne_api (quando os roles existem).

Revision ID: 0004_experiences
Revises: 0003_gemini_narration
Create Date: 2026-12-02
"""
import sqlalchemy as sa
from alembic import op

revision = "0004_experiences"
down_revision = "0003_gemini_narration"
branch_labels = None
depends_on = None

_CRED = "https://credentials.databricks.com/"
# Ordem de exibição dentro de cada bloco: kind, period, title, organization, location, summary, current, url
SEED = [
    ("work", "set. 2025 — atual", "Engenheiro de Dados", "INFO4", None,
     "Atuação atual como Engenheiro de Dados.", True, None),
    ("education", "set. 2026 — cursando", "Engenharia de Software", "UNOPAR", None,
     "Graduação em andamento.", False, None),
    ("education", "jan. 2025 — ago. 2025 · 8 meses", "Formação em tecnologia",
     "Serratec — Parque Tecnológico da Região Serrana", "Petrópolis, RJ",
     "Início da trajetória profissional na área de tecnologia.", False, None),
    ("education", "Em andamento", "Inglês", "Curso de idioma", None,
     "Nível básico a intermediário. Maior facilidade em leitura e escrita; conversação em desenvolvimento.",
     False, None),
    ("certification", "jul. 2026", "Databricks Certified Data Engineer Associate", "Databricks", None,
     "Certificação profissional", False, _CRED + "5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm"),
    ("certification", "mai. 2026", "Databricks SQL Analytics Knowledge Badge", "Databricks", None,
     "Knowledge Badge", False, _CRED + "e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb"),
]


def _if_role(role: str, sql: str) -> None:
    op.execute(f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN {sql}; END IF; END $$;")


def upgrade() -> None:
    op.execute(
        "CREATE TABLE public.experiences ("
        "id UUID PRIMARY KEY DEFAULT gen_random_uuid(), "
        "kind VARCHAR(20) NOT NULL CONSTRAINT experiences_kind_check "
        "CHECK (kind IN ('work', 'education', 'certification')), "
        "period VARCHAR(80) NOT NULL, title VARCHAR(120) NOT NULL, organization VARCHAR(120) NOT NULL, "
        "location VARCHAR(120), summary VARCHAR(500) NOT NULL, current BOOLEAN NOT NULL DEFAULT false, "
        "credential_url VARCHAR(500), created_at TIMESTAMPTZ NOT NULL DEFAULT now())"
    )
    op.execute("ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY")
    for role in ("anon", "authenticated"):
        _if_role(role, f"REVOKE ALL ON public.experiences FROM {role}")
    _if_role("nocturne_api", "GRANT SELECT, INSERT, UPDATE, DELETE ON public.experiences TO nocturne_api")
    _if_role("nocturne_api", "CREATE POLICY api_all ON public.experiences FOR ALL TO nocturne_api "
                             "USING (true) WITH CHECK (true)")
    insert = sa.text(
        "INSERT INTO public.experiences (kind, period, title, organization, location, summary, current, "
        "credential_url, created_at) VALUES (:kind, :period, :title, :organization, :location, :summary, :current, "
        ":url, now() - make_interval(secs => :n))"
    )
    keys = ("kind", "period", "title", "organization", "location", "summary", "current", "url")
    for n, row in enumerate(SEED):
        op.get_bind().execute(insert, {**dict(zip(keys, row, strict=True)), "n": n})


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS public.experiences")
