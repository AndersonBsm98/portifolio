"""Configuração da POC OpenRouter (feature 004). Separada de app.core.config.Settings de propósito."""

from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import BACKEND_DIR

POC_DIR = Path(__file__).resolve().parent
REFERENCE_VIDEO = Path(r"D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4")


class PocSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    OPENROUTER_API_KEY: SecretStr = SecretStr("")
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    OPENROUTER_MODEL: str = "google/gemma-4-26b-a4b-it:free"
    OPENROUTER_VIDEO_PATH: Path = REFERENCE_VIDEO
    OPENROUTER_PROMPT_PATH: Path = POC_DIR / "prompts" / "narration.md"
    OPENROUTER_STRATEGY: Literal["auto", "video", "frames"] = "auto"
    OPENROUTER_TIMEOUT_SECONDS: int = Field(180, gt=0)
    OPENROUTER_MAX_RETRIES: int = Field(1, ge=0, le=1)
    OPENROUTER_MAX_FRAMES: int = Field(20, ge=1, le=20)
    OPENROUTER_FRAME_INTERVAL_SECONDS: float = Field(2.0, gt=0)
    OPENROUTER_FRAME_DIFF_THRESHOLD: float = Field(4.0, ge=0, le=255)
    OPENROUTER_MAX_VIDEO_MB: int = Field(20, gt=0)
    OPENROUTER_MAX_VIDEO_SECONDS: int = Field(120, gt=0)
    FFMPEG_BIN: str = "ffmpeg"
    FFPROBE_BIN: str = "ffprobe"

    @field_validator("OPENROUTER_BASE_URL")
    @classmethod
    def _strip_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @property
    def api_key(self) -> str:
        return self.OPENROUTER_API_KEY.get_secret_value().strip()


def load_settings(**overrides) -> PocSettings:
    return PocSettings(**overrides)


def results_dir() -> Path:
    path = POC_DIR / "results"
    path.mkdir(parents=True, exist_ok=True)
    return path


def public_config(settings: PocSettings) -> dict:
    """Todos os campos de configuração, exceto a chave."""
    data = settings.model_dump(exclude={"OPENROUTER_API_KEY"})
    data["OPENROUTER_API_KEY"] = "configurada" if settings.api_key else "ausente"
    return {key: str(value) if isinstance(value, Path) else value for key, value in data.items()}
