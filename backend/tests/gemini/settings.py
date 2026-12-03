"""Configuração da POC Gemini (feature 005). Separada de app.core.config.Settings de propósito.

A chave é lida de GEMINI_API_KEY ou, se ausente, de GOOGLE_API_STUDIO (nome já usado no .env do proprietário).
"""

from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import BACKEND_DIR
from tests.openrouter.settings import REFERENCE_VIDEO

POC_DIR = Path(__file__).resolve().parent


class GeminiSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore",
                                      populate_by_name=True)

    GEMINI_API_KEY: SecretStr = Field(SecretStr(""), validation_alias=AliasChoices("GEMINI_API_KEY",
                                                                                   "GOOGLE_API_STUDIO"))
    GEMINI_MODEL: str = "gemini-2.5-flash-lite"
    GEMINI_TIMEOUT_SECONDS: int = Field(300, gt=0)
    GEMINI_FREE_TIER_CONFIRMED: bool = False
    GEMINI_VIDEO_UPLOAD_AUTHORIZED: bool = False
    GEMINI_VIDEO_PATH: Path = REFERENCE_VIDEO
    GEMINI_PROMPT_PATH: Path = POC_DIR / "prompt.txt"
    GEMINI_STRUCTURED_OUTPUT: bool = True
    GEMINI_MAX_OUTPUT_TOKENS: int = Field(8192, ge=512, le=65536)
    GEMINI_POLL_INTERVAL_SECONDS: float = Field(5.0, ge=1, le=30)
    GEMINI_MAX_RETRIES: int = Field(1, ge=0, le=1)
    GEMINI_MAX_VIDEO_MB: int = Field(2048, gt=0)
    FFPROBE_BIN: str = "ffprobe"

    @field_validator("GEMINI_MODEL")
    @classmethod
    def _flash_lite_only(cls, value: str) -> str:
        value = value.strip().removeprefix("models/")
        if "flash-lite" not in value:
            raise ValueError("a POC só aceita modelos Flash-Lite (GEMINI_MODEL deve conter 'flash-lite')")
        return value

    @property
    def api_key(self) -> str:
        return self.GEMINI_API_KEY.get_secret_value().strip()


def load_settings(**overrides) -> GeminiSettings:
    return GeminiSettings(**overrides)


def results_dir() -> Path:
    path = POC_DIR / "results"
    path.mkdir(parents=True, exist_ok=True)
    return path


def public_config(settings: GeminiSettings) -> dict:
    """Todos os campos de configuração, exceto a chave."""
    data = settings.model_dump(exclude={"GEMINI_API_KEY"})
    data["GEMINI_API_KEY"] = "configurada" if settings.api_key else "ausente"
    return {key: str(value) if isinstance(value, Path) else value for key, value in data.items()}
