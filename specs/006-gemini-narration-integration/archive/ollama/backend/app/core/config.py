"""Configuração da aplicação, lida de variáveis de ambiente e de backend/.env."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]

MIN_SECRET_BYTES = 32
MULTIPART_MARGIN_BYTES = 1024 * 1024
NARRATION_TEXT_MAX_CHARS = 12_000


class Settings(BaseSettings):
    # extra="ignore": o .env do projeto também guarda variáveis do Supabase que o backend não usa.
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"

    DATABASE_URL: str
    MIGRATION_DATABASE_URL: str = ""
    TEST_DATABASE_URL: str = ""

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: Literal["HS256"] = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    MEDIA_SIGNING_KEY: str
    MEDIA_URL_TTL_MINUTES: int = 120

    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15

    STORAGE_PROVIDER: Literal["local"] = "local"
    STORAGE_ROOT: Path
    MAX_VIDEO_SIZE_MB: int = 500
    MAX_VIDEO_DURATION_SECONDS: int = 600
    FFMPEG_BIN: str = "ffmpeg"
    FFPROBE_BIN: str = "ffprobe"

    AI_PROVIDER: Literal["local"] = "local"
    AI_MODEL: str = ""
    AI_BASE_URL: str = "http://localhost:11434"
    AI_JOB_TIMEOUT_SECONDS: int = 1200
    AI_DAILY_LIMIT: int = 20
    AI_MAX_FRAMES: int = 16
    AI_TARGET_OUTPUT_CHARS: int = 8000
    AI_NUM_CTX: int = 8192

    TTS_PROVIDER: Literal["local", "none"] = "none"
    TTS_BIN: str = "piper"
    TTS_VOICE_MODEL: str = ""

    @field_validator("JWT_SECRET_KEY", "MEDIA_SIGNING_KEY")
    @classmethod
    def _secret_length(cls, value: str) -> str:
        if len(value.encode("utf-8")) < MIN_SECRET_BYTES:
            raise ValueError(f"precisa ter pelo menos {MIN_SECRET_BYTES} bytes")
        return value

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, value):
        if isinstance(value, str):
            value = [item.strip() for item in value.split(",") if item.strip()]
        if any(origin == "*" for origin in value):
            raise ValueError('"*" não é permitido; liste as origens explicitamente')
        return value

    @field_validator("STORAGE_ROOT")
    @classmethod
    def _storage_writable(cls, value: Path) -> Path:
        value = value.expanduser().resolve()
        try:
            value.mkdir(parents=True, exist_ok=True)
            probe = value / ".write-test"
            probe.write_bytes(b"")
            probe.unlink()
        except OSError as exc:
            raise ValueError(f"STORAGE_ROOT não pode ser gravado: {exc}") from exc
        return value

    @property
    def max_video_bytes(self) -> int:
        return self.MAX_VIDEO_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
