"""Configuração da aplicação, lida de variáveis de ambiente e de backend/.env."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]

MIN_SECRET_BYTES = 32
MULTIPART_MARGIN_BYTES = 1024 * 1024
NARRATION_TEXT_MAX_CHARS = 12_000
# Modelos Flash-Lite gratuitos com entrada de vídeo (POC 005, research R1). Nenhum outro é aceito.
FREE_VIDEO_FLASH_LITE = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite")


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

    AI_PROVIDER: Literal["gemini"] = "gemini"
    AI_JOB_TIMEOUT_SECONDS: int = 900
    AI_DAILY_LIMIT: int = 20

    # Google Gemini (feature 006). A chave também é aceita como GOOGLE_API_STUDIO (nome usado na POC 005).
    GEMINI_API_KEY: SecretStr = Field(default=SecretStr(""),
                                      validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_STUDIO"))
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_TIMEOUT_SECONDS: int = Field(default=300, gt=0)
    GEMINI_POLL_INTERVAL_SECONDS: float = Field(default=5.0, ge=1, le=30)
    GEMINI_FREE_TIER_CONFIRMED: bool = False
    GEMINI_VIDEO_UPLOAD_AUTHORIZED: bool = False

    TTS_PROVIDER: Literal["local", "none"] = "none"
    TTS_BIN: str = "piper"
    TTS_VOICE_MODEL: str = ""

    @field_validator("JWT_SECRET_KEY", "MEDIA_SIGNING_KEY")
    @classmethod
    def _secret_length(cls, value: str) -> str:
        if len(value.encode("utf-8")) < MIN_SECRET_BYTES:
            raise ValueError(f"precisa ter pelo menos {MIN_SECRET_BYTES} bytes")
        return value

    @field_validator("GEMINI_MODEL")
    @classmethod
    def _free_flash_lite_only(cls, value: str) -> str:
        value = value.strip().removeprefix("models/")
        if value not in FREE_VIDEO_FLASH_LITE:
            raise ValueError(f"GEMINI_MODEL fora da lista de modelos gratuitos permitidos: {', '.join(FREE_VIDEO_FLASH_LITE)}")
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
