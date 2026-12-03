import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError


def test_connection(clean_db):
    with clean_db.connect() as conn:
        assert conn.execute(text("SELECT 1")).scalar() == 1


def test_project_defaults(clean_db):
    with clean_db.begin() as conn:
        row = conn.execute(text("INSERT INTO public.projects (title) VALUES ('Teste') "
                                "RETURNING icon, upload_status, narration_status, audio_status, status, "
                                "description, technologies")).one()
    assert row.icon == "layers"
    assert row.upload_status == "empty"
    assert row.narration_status == "pending"
    assert row.audio_status == "none"
    assert row.status == "draft"
    assert row.description == ""
    assert row.technologies == []


@pytest.mark.parametrize("column,value", [("status", "archived"), ("upload_status", "x"), ("audio_status", "x"),
                                          ("narration_status", "idle")])
def test_check_constraints(clean_db, column, value):
    with pytest.raises(IntegrityError):
        with clean_db.begin() as conn:
            conn.execute(text(f"INSERT INTO public.projects (title, {column}) VALUES ('T', :v)"), {"v": value})


def test_duplicate_username_rejected(clean_db):
    with clean_db.begin() as conn:
        conn.execute(text("INSERT INTO private.users (username, password_hash) VALUES ('ana', 'h')"))
    with pytest.raises(IntegrityError):
        with clean_db.begin() as conn:
            conn.execute(text("INSERT INTO private.users (username, password_hash) VALUES ('ana', 'h')"))


BRIEFING_PROJECTS = ("CREATE TABLE public.projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "
    "title varchar(200) NOT NULL, description text NOT NULL DEFAULT '', technical_spec text, "
    "technologies text[] NOT NULL DEFAULT '{}', video_path text, narration_path text, "
    "narration_text text, narration_status varchar(20) NOT NULL DEFAULT 'pending', "
    "ai_context text, thumbnail_path text, duration_seconds integer, "
    "status varchar(20) NOT NULL DEFAULT 'draft', created_at timestamptz NOT NULL DEFAULT now(), "
    "updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz)")

# Schema real do Supabase verificado em 2026-11-28: sem narration_status; icon e upload_status criados à mão.
SUPABASE_PROJECTS = ("CREATE TABLE public.projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "
    "title varchar(200) NOT NULL, description text, technical_spec text, technologies text[] DEFAULT '{}', "
    "video_path text, narration_path text, narration_text text, thumbnail_path text, "
    "duration_seconds integer CONSTRAINT projects_duration_seconds_check CHECK (duration_seconds >= 0), "
    "status varchar(20) NOT NULL DEFAULT 'draft' CONSTRAINT projects_status_check "
    "CHECK (status IN ('draft','published')), created_at timestamptz NOT NULL DEFAULT now(), "
    "updated_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz, ai_context text, icon varchar(100), "
    "upload_status varchar(20) NOT NULL DEFAULT 'empty' CONSTRAINT projects_upload_status_check "
    "CHECK (upload_status IN ('empty','uploading','ready','failed')))")


@pytest.mark.parametrize("projects_ddl", [BRIEFING_PROJECTS, SUPABASE_PROJECTS], ids=["briefing", "supabase_real"])
def test_alembic_upgrade_on_preexisting_tables(clean_db, projects_ddl):
    """0001 (stamp) + 0002 sobre tabelas criadas à mão: só adiciona/alinha, nunca recria."""
    import subprocess
    import sys

    from sqlalchemy import create_engine

    from tests.conftest import TEST_DB_URL

    admin = create_engine(TEST_DB_URL.rsplit("/", 1)[0] + "/postgres", isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS nocturne_migtest WITH (FORCE)"))
        conn.execute(text("CREATE DATABASE nocturne_migtest"))
    mig_url = TEST_DB_URL.rsplit("/", 1)[0] + "/nocturne_migtest"
    eng = create_engine(mig_url)
    with eng.begin() as conn:
        conn.execute(text("CREATE SCHEMA private"))
        conn.execute(text("CREATE TABLE private.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "
                          "username varchar(100) UNIQUE NOT NULL, password_hash text NOT NULL, "
                          "is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), "
                          "updated_at timestamptz NOT NULL DEFAULT now())"))
        conn.execute(text(projects_ddl))
        conn.execute(text("INSERT INTO public.projects (title, video_path) VALUES ('Antigo', 'projects/x/video.mp4')"))
    eng.dispose()
    cwd = __import__("pathlib").Path(__file__).resolve().parents[1]
    for args in (["stamp", "0001_baseline"], ["upgrade", "head"]):
        result = subprocess.run([sys.executable, "-m", "alembic", "-x", f"db_url={mig_url}", *args], cwd=cwd,
                                capture_output=True, text=True)
        assert result.returncode == 0, result.stderr
    eng = create_engine(mig_url)
    with eng.connect() as conn:
        row = conn.execute(text("SELECT title, icon, upload_status, audio_status, narration_status "
                                "FROM public.projects")).one()
        assert tuple(row) == ("Antigo", "layers", "ready", "none", "pending")
        assert conn.execute(text("SELECT version_num FROM private.alembic_version")).scalar() == "0005_certifications"
        icon = conn.execute(text("SELECT character_maximum_length, is_nullable, column_default FROM "
                                 "information_schema.columns WHERE table_name='projects' AND column_name='icon'")).one()
        assert icon[0] == 30 and icon[1] == "NO" and "layers" in icon[2]
        checks = set(conn.execute(text("SELECT conname FROM pg_constraint "
                                       "WHERE conrelid='public.projects'::regclass AND contype='c'")).scalars())
        assert {"projects_narration_status_check", "projects_upload_status_check",
                "projects_audio_status_check"} <= checks
    eng.dispose()
    # A aplicação consegue gravar e ler um projeto completo nesse schema.
    from app.core import database
    from app.projects import repository

    database.configure(mig_url)
    with database.session_factory()() as session:
        project = repository.create(session, title="Novo", description="d", technologies=["Python"])
        session.commit()
        assert repository.get(session, project.id).narration_status == "pending"
    database.get_engine().dispose()
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS nocturne_migtest WITH (FORCE)"))
    admin.dispose()


# --- Migração 0005_certifications (feature 007) ----------------------------------------------

@pytest.fixture
def certdb():
    """Banco próprio na 0003, com os roles do Supabase; devolve (engine, rodar alembic)."""
    import subprocess
    import sys
    from pathlib import Path

    from sqlalchemy import create_engine

    from tests.conftest import TEST_DB_URL

    base = TEST_DB_URL.rsplit("/", 1)[0]
    admin = create_engine(base + "/postgres", isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS nocturne_certtest WITH (FORCE)"))
        conn.execute(text("CREATE DATABASE nocturne_certtest"))
        for role in ("anon", "nocturne_api"):
            if not conn.execute(text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": role}).scalar():
                conn.execute(text(f"CREATE ROLE {role}"))
    url = base + "/nocturne_certtest"
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA private"))
        conn.execute(text(BRIEFING_PROJECTS))

    def alembic(*args, ok=True):
        result = subprocess.run([sys.executable, "-m", "alembic", "-x", f"db_url={url}", *args],
                                cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True,
                                encoding="utf-8", errors="replace")
        assert (result.returncode == 0) is ok, result.stderr
        return result.stderr

    alembic("stamp", "0001_baseline")
    alembic("upgrade", "0003_gemini_narration")
    yield engine, alembic
    engine.dispose()
    with admin.connect() as conn:
        conn.execute(text("DROP DATABASE IF EXISTS nocturne_certtest WITH (FORCE)"))
    admin.dispose()


def _rows(engine, sql):
    with engine.connect() as conn:
        return [tuple(r) for r in conn.execute(text(sql))]


CERTS = "SELECT id, name, issued_on, issuer, type, credential_url, created_at FROM public.certifications ORDER BY name"
EXTRA = ("INSERT INTO public.experiences (kind, period, title, organization, summary) "
         "VALUES ('certification', '{}', 'AZ-900', 'Microsoft', '{}') RETURNING id")


def test_0005_from_0003(certdb):
    engine, alembic = certdb
    alembic("upgrade", "0005_certifications")
    rows = _rows(engine, CERTS)
    assert [(r[1], str(r[2]), r[3], r[4]) for r in rows] == [
        ("Databricks Certified Data Engineer Associate", "2026-07-01", "Databricks", "Certificação profissional"),
        ("Databricks SQL Analytics Knowledge Badge", "2026-05-01", "Databricks", "Knowledge Badge")]
    assert all(r[5].startswith("https://credentials.databricks.com/") for r in rows)
    assert _rows(engine, "SELECT kind, count(*) FROM public.experiences GROUP BY kind ORDER BY kind") == [
        ("education", 3), ("work", 1)]


def test_0005_from_0004_with_extra_and_round_trip(certdb):
    engine, alembic = certdb
    alembic("upgrade", "0004_experiences")
    with engine.begin() as conn:
        extra = conn.execute(text(EXTRA.format("dez. 2026", "Prova"))).scalar()
    ids = set(_rows(engine, "SELECT id FROM public.experiences WHERE kind = 'certification'"))
    alembic("upgrade", "0005_certifications")
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO public.certifications (name, issued_on) VALUES ('Só nome', '2025-03-01')"))
    rows = _rows(engine, CERTS)
    assert ids < {(r[0],) for r in rows} and extra in {r[0] for r in rows}
    alembic("downgrade", "0004_experiences")
    alembic("upgrade", "0005_certifications")
    assert _rows(engine, CERTS) == rows


@pytest.mark.parametrize("period,kind_text", [("2026?", "Prova"), ("dez. 2026", "x" * 121)])
def test_0005_aborts_without_loss(certdb, period, kind_text):
    engine, alembic = certdb
    alembic("upgrade", "0004_experiences")
    with engine.begin() as conn:
        extra = conn.execute(text(EXTRA.format(period, kind_text))).scalar()
    assert str(extra) in alembic("upgrade", "0005_certifications", ok=False)
    assert _rows(engine, "SELECT version_num FROM private.alembic_version") == [("0004_experiences",)]
    assert _rows(engine, "SELECT to_regclass('public.certifications')") == [(None,)]
    assert _rows(engine, "SELECT count(*) FROM public.experiences") == [(7,)]


def test_0005_roles(certdb):
    from sqlalchemy.exc import ProgrammingError

    engine, alembic = certdb
    with engine.begin() as conn:  # o Supabase concede acesso a anon por padrão em tabelas novas
        conn.execute(text("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon"))
    alembic("upgrade", "0005_certifications")
    with engine.begin() as conn:
        conn.execute(text("SET LOCAL ROLE nocturne_api"))
        conn.execute(text("INSERT INTO public.certifications (name, issued_on) VALUES ('x', '2026-01-01')"))
        conn.execute(text("UPDATE public.certifications SET name = 'y' WHERE name = 'x'"))
        assert conn.execute(text("DELETE FROM public.certifications WHERE name = 'y'")).rowcount == 1
    with pytest.raises(ProgrammingError), engine.begin() as conn:
        conn.execute(text("SET LOCAL ROLE anon"))
        conn.execute(text("SELECT * FROM public.certifications"))
