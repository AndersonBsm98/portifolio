"""Certificações em tabela própria (feature 007, data-model §2).

Move as linhas kind = 'certification' de public.experiences e deixa a origem só com experiência e formação.
Período que não seja "mmm. aaaa" interrompe a migração sem gravar nada.

Revision ID: 0005_certifications
Revises: 0004_experiences
Create Date: 2026-12-02
"""
import re
from datetime import date

import sqlalchemy as sa
from alembic import op

revision = "0005_certifications"
down_revision = "0004_experiences"
branch_labels = None
depends_on = None

MONTHS = ("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")
_PERIOD = re.compile(r"^([a-zç]{3})[a-zç]*\.?\s+(?:de\s+)?(\d{4})$")


def _issued_on(period: str) -> date | None:
    match = _PERIOD.match(period.strip().lower())
    if not match or match[1] not in MONTHS or not 1950 <= int(match[2]) <= 2100:
        return None
    return date(int(match[2]), MONTHS.index(match[1]) + 1, 1)


def _if_role(role: str, sql: str) -> None:
    op.execute(f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN {sql}; END IF; END $$;")


def _kind_check(*kinds: str) -> None:
    op.execute("ALTER TABLE public.experiences DROP CONSTRAINT experiences_kind_check")
    op.execute("ALTER TABLE public.experiences ADD CONSTRAINT experiences_kind_check CHECK (kind IN ("
               + ", ".join(f"'{k}'" for k in kinds) + "))")


def upgrade() -> None:
    op.execute(
        "CREATE TABLE public.certifications ("
        "id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name VARCHAR(120) NOT NULL, "
        "issued_on DATE NOT NULL CONSTRAINT certifications_issued_on_day_check CHECK (EXTRACT(DAY FROM issued_on) = 1), "
        "credential_url VARCHAR(500), issuer VARCHAR(120), type VARCHAR(120), "
        "created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())"
    )
    op.execute("ALTER TABLE public.certifications ENABLE ROW LEVEL SECURITY")
    for role in ("anon", "authenticated"):
        _if_role(role, f"REVOKE ALL ON public.certifications FROM {role}")
    _if_role("nocturne_api", "GRANT SELECT, INSERT, UPDATE, DELETE ON public.certifications TO nocturne_api")
    _if_role("nocturne_api", "CREATE POLICY api_all ON public.certifications FOR ALL TO nocturne_api "
                             "USING (true) WITH CHECK (true)")

    bind = op.get_bind()
    op.execute("LOCK TABLE public.experiences IN ACCESS EXCLUSIVE MODE")
    rows = bind.execute(sa.text("SELECT * FROM public.experiences WHERE kind = 'certification'")).mappings().all()
    problems = []
    for row in rows:
        if _issued_on(row["period"]) is None:
            problems.append(f"{row['id']}: período não reconhecido ({row['period']!r}); use \"jul. 2026\"")
        if len(row["summary"]) > 120:
            problems.append(f"{row['id']}: tipo com mais de 120 caracteres")
    if problems:
        raise RuntimeError("Certificações a corrigir antes de migrar (nada foi gravado):\n" + "\n".join(problems))
    for row in rows:
        bind.execute(
            sa.text("INSERT INTO public.certifications (id, name, issued_on, credential_url, issuer, type, created_at) "
                    "VALUES (:id, :title, :issued_on, :credential_url, NULLIF(:organization, '—'), "
                    "NULLIF(:summary, '—'), :created_at)"),
            {**row, "issued_on": _issued_on(row["period"])},
        )
    if bind.execute(sa.text("SELECT count(*) FROM public.certifications")).scalar() != len(rows):
        raise RuntimeError("Contagem de certificações migradas não confere.")
    op.execute("DELETE FROM public.experiences WHERE kind = 'certification'")
    _kind_check("work", "education")
    op.execute("ALTER TABLE public.experiences DROP COLUMN credential_url")


def downgrade() -> None:
    op.execute("ALTER TABLE public.experiences ADD COLUMN credential_url VARCHAR(500)")
    _kind_check("work", "education", "certification")
    months = "ARRAY[" + ", ".join(f"'{m}'" for m in MONTHS) + "]"
    op.execute(
        "INSERT INTO public.experiences (id, kind, period, title, organization, summary, credential_url, created_at) "
        f"SELECT id, 'certification', ({months})[EXTRACT(MONTH FROM issued_on)::int] || '. ' || "
        "EXTRACT(YEAR FROM issued_on)::int, name, COALESCE(issuer, '—'), COALESCE(type, '—'), credential_url, "
        "created_at FROM public.certifications"
    )
    op.execute("DROP TABLE public.certifications")
