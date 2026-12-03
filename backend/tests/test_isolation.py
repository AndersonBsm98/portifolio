"""A suíte aborta se o banco de testes não estiver isolado do banco real."""

import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def _run_pytest(env_overrides):
    env = {**os.environ, **env_overrides}
    return subprocess.run([sys.executable, "-m", "pytest", "tests/test_core.py::test_health", "-q", "-p",
                           "no:cacheprovider"], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120)


def test_aborts_when_test_db_equals_real_db():
    url = "postgresql+psycopg://u:p@db.exemplo.supabase.co:5432/postgres"
    result = _run_pytest({"TEST_DATABASE_URL": url, "DATABASE_URL": url})
    assert result.returncode != 0
    assert "igual a DATABASE_URL" in (result.stdout + result.stderr)
