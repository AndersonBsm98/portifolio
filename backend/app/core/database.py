"""Engine SQLAlchemy, sessões e dependência get_db."""

import logging
from collections.abc import Iterator

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

logger = logging.getLogger("nocturne.database")

_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def normalize_url(url: str) -> str:
    """Força o driver psycopg 3 (postgresql:// → postgresql+psycopg://)."""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def build_engine(url: str) -> Engine:
    url = normalize_url(url)
    parsed = make_url(url)
    connect_args = {}
    # Fora de localhost, exige TLS mesmo que a URL não traga sslmode.
    if parsed.host not in _LOCAL_HOSTS and "sslmode" not in parsed.query:
        connect_args["sslmode"] = "require"
    return create_engine(
        url,
        pool_size=5,
        max_overflow=2,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


def configure(url: str) -> Engine:
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    _engine = build_engine(url)
    _session_factory = sessionmaker(bind=_engine, expire_on_commit=False)
    return _engine


def get_engine() -> Engine:
    if _engine is None:
        raise RuntimeError("Banco não configurado: chame database.configure() no lifespan.")
    return _engine


def session_factory() -> sessionmaker[Session]:
    if _session_factory is None:
        raise RuntimeError("Banco não configurado: chame database.configure() no lifespan.")
    return _session_factory


def get_db() -> Iterator[Session]:
    session = session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def check_connection() -> None:
    """Falha rápido no boot, sem expor a URL na mensagem."""
    try:
        with get_engine().connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        raise RuntimeError(
            f"Não foi possível conectar ao banco ({type(exc).__name__}). "
            "Confira DATABASE_URL, a rede e o role nocturne_api."
        ) from None
