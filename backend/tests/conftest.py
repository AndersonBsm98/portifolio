"""Fixtures da suíte. Usa SEMPRE um banco descartável (TEST_DATABASE_URL) e um STORAGE_ROOT temporário."""

import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine, text

from app.certifications import models as _certifications  # noqa: F401  (registra a tabela)
from app.core.config import BACKEND_DIR, Settings
from app.core.database import normalize_url
from app.core.security import hash_password
from app.experiences import models as _experiences  # noqa: F401  (registra a tabela)
from app.projects.models import Base

SECRET = "x" * 48
DEFAULT_TEST_DB = "postgresql+psycopg://postgres:postgres@localhost:55432/nocturne_test"
FFMPEG = shutil.which("ffmpeg")


class _EnvFile(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")
    DATABASE_URL: str = ""
    TEST_DATABASE_URL: str = ""


def _test_db_url() -> str:
    env = _EnvFile()
    url = os.environ.get("TEST_DATABASE_URL") or env.TEST_DATABASE_URL or DEFAULT_TEST_DB
    real = os.environ.get("DATABASE_URL") or env.DATABASE_URL
    if not url:
        pytest.exit("TEST_DATABASE_URL vazio: a suíte não roda contra o banco real.", returncode=2)
    if real and normalize_url(url) == normalize_url(real):
        pytest.exit("TEST_DATABASE_URL é igual a DATABASE_URL: abortado para não tocar no banco real.", returncode=2)
    return url


TEST_DB_URL = _test_db_url()


@pytest.fixture(scope="session")
def db_engine():
    engine = create_engine(normalize_url(TEST_DB_URL))
    try:
        with engine.begin() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        pytest.exit(f"Banco de testes inacessível ({type(exc).__name__}). Suba o Docker postgres:17.", returncode=2)
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS private CASCADE"))
        conn.execute(text("DROP TABLE IF EXISTS public.projects CASCADE"))
        conn.execute(text("DROP TABLE IF EXISTS public.experiences, public.certifications CASCADE"))
        conn.execute(text("CREATE SCHEMA private"))
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def clean_db(db_engine):
    with db_engine.begin() as conn:
        conn.execute(text("TRUNCATE public.projects, public.experiences, public.certifications, private.users"))
    yield db_engine


def make_settings(tmp_path: Path, **overrides) -> Settings:
    values = dict(
        DATABASE_URL=TEST_DB_URL, TEST_DATABASE_URL=TEST_DB_URL, JWT_SECRET_KEY=SECRET, MEDIA_SIGNING_KEY="m" * 48,
        STORAGE_ROOT=tmp_path / "video", CORS_ORIGINS="http://localhost:5173",
        TTS_PROVIDER="none", LOG_LEVEL="INFO",
    )
    values.update(overrides)
    return Settings(_env_file=None, **values)


@pytest.fixture
def settings(tmp_path):
    return make_settings(tmp_path)


@pytest.fixture
def narrator():
    from tests.fakes import FakeNarrator

    return FakeNarrator()


@pytest.fixture
def synthesizer():
    from tests.fakes import FakeSynthesizer

    return FakeSynthesizer()


@pytest.fixture
def app_factory(clean_db, tmp_path, narrator, synthesizer):
    from app.main import create_app

    clients = []

    def factory(**overrides):
        app = create_app(make_settings(tmp_path, **overrides), narrator=narrator, synthesizer=synthesizer)
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(app_factory):
    return app_factory()


@pytest.fixture
def owner(clean_db):
    """Cria o proprietário direto no banco de teste e devolve (username, senha)."""
    password = "senha-super-segura-123"
    with clean_db.begin() as conn:
        conn.execute(text("INSERT INTO private.users (username, password_hash, is_active) VALUES (:u, :h, true)"),
                     {"u": "anderson", "h": hash_password(password)})
    return "anderson", password


@pytest.fixture
def auth(client, owner):
    response = client.post("/auth/login", json={"username": owner[0], "password": owner[1]})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def wait_for(predicate, timeout: float = 15.0, interval: float = 0.05):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = predicate()
        if result:
            return result
        time.sleep(interval)
    raise AssertionError("condição não atingida no tempo limite")


# --- vídeos de teste gerados com FFmpeg ------------------------------------------------------

def _ffmpeg(*args: str) -> None:
    subprocess.run([FFMPEG, "-y", "-v", "error", *args], check=True, capture_output=True)


@pytest.fixture(scope="session")
def videos(tmp_path_factory):
    if not FFMPEG:
        pytest.skip("FFmpeg não encontrado")
    base = tmp_path_factory.mktemp("videos")
    out = {}
    out["valid"] = base / "valid.mp4"
    _ffmpeg("-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=3", "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(out["valid"]))
    out["moov_end"] = base / "moov_end.mp4"
    _ffmpeg("-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=3", "-c:v", "libx264", "-pix_fmt", "yuv420p",
            str(out["moov_end"]))
    out["long"] = base / "long.mp4"
    _ffmpeg("-f", "lavfi", "-i", "testsrc=size=160x120:rate=5:duration=12", "-c:v", "libx264", "-pix_fmt", "yuv420p",
            str(out["long"]))
    out["mov"] = base / "renamed_mov.mp4"
    _ffmpeg("-f", "lavfi", "-i", "testsrc=size=160x120:rate=5:duration=2", "-c:v", "mjpeg", "-f", "mov",
            str(out["mov"]))
    out["text"] = base / "texto.mp4"
    out["text"].write_text("isto não é um vídeo")
    try:
        out["hevc"] = base / "hevc.mp4"
        _ffmpeg("-f", "lavfi", "-i", "testsrc=size=160x120:rate=5:duration=2", "-c:v", "libx265",
                "-pix_fmt", "yuv420p", "-tag:v", "hvc1", str(out["hevc"]))
    except subprocess.CalledProcessError:
        out.pop("hevc")
    return out


def upload(client, project_id, path: Path, headers, filename=None, content_type="video/mp4"):
    with open(path, "rb") as fh:
        return client.post(f"/projects/{project_id}/video", headers=headers,
                           files={"file": (filename or path.name, fh, content_type)})


def new_project(client, headers, **body) -> dict:
    payload = {"title": "Midas Park", "description": "Ocupação de estacionamentos.",
               "technologies": ["Airflow", "Postgres"], **body}
    response = client.post("/projects", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()
