"""Ambiente Alembic restrito às tabelas do Nocturne (public.projects, public.experiences, public.certifications e private.users).

Nunca enxerga os schemas internos do Supabase (auth, storage, realtime...).
"""
import os

from alembic import context
from sqlalchemy import create_engine, pool
from sqlalchemy.engine import make_url

from app.core.database import normalize_url
from app.certifications import models as _certifications  # noqa: F401  (registra a tabela)
from app.experiences import models as _experiences  # noqa: F401  (registra a tabela)
from app.projects.models import Base

config = context.config
target_metadata = Base.metadata

ALLOWED_SCHEMAS = {"public", "private"}
ALLOWED_TABLES = {"projects", "experiences", "certifications", "users", "alembic_version"}


def _env_file_url() -> str:
    from pydantic_settings import BaseSettings, SettingsConfigDict

    from app.core.config import BACKEND_DIR

    class _MigrationSettings(BaseSettings):
        model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")
        MIGRATION_DATABASE_URL: str = ""

    return _MigrationSettings().MIGRATION_DATABASE_URL


def _url() -> str:
    # Ordem: -x db_url=... > variável de ambiente > backend/.env (evita senha na linha de comando).
    url = (context.get_x_argument(as_dictionary=True).get("db_url")
           or os.environ.get("MIGRATION_DATABASE_URL") or _env_file_url())
    if not url:
        raise SystemExit("Informe a URL do role de migração: alembic -x db_url=<url> ... "
                         "(ou a variável MIGRATION_DATABASE_URL).")
    return url


def include_name(name, type_, parent_names):
    if type_ == "schema":
        return name in ALLOWED_SCHEMAS
    if type_ == "table":
        return name in ALLOWED_TABLES
    return True


def include_object(obj, name, type_, reflected, compare_to):
    if type_ == "table":
        return name in ALLOWED_TABLES and (obj.schema or "public") in ALLOWED_SCHEMAS
    return True


def run_migrations_online() -> None:
    url = normalize_url(_url())
    parsed = make_url(url)
    connect_args = {}
    if parsed.host not in {"localhost", "127.0.0.1", "::1"} and "sslmode" not in parsed.query:
        connect_args["sslmode"] = "require"
    engine = create_engine(url, poolclass=pool.NullPool, connect_args=connect_args)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            version_table_schema="private",
            include_schemas=True,
            include_name=include_name,
            include_object=include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    raise SystemExit("Modo offline não suportado; rode com uma conexão (-x db_url=...).")
run_migrations_online()
