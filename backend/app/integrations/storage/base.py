"""Interface do storage de mídia. A V1 usa disco local; S3/R2/Supabase Storage entram por aqui."""

import enum
import uuid
from abc import ABC, abstractmethod
from pathlib import Path


class MediaKind(str, enum.Enum):
    video = "video"
    audio = "audio"
    thumbnail = "thumbnail"

    @property
    def filename(self) -> str:
        return {"video": "video.mp4", "audio": "narration.mp3", "thumbnail": "thumbnail.webp"}[self.value]

    @property
    def content_type(self) -> str:
        return {"video": "video/mp4", "audio": "audio/mpeg", "thumbnail": "image/webp"}[self.value]


class MediaStorage(ABC):
    @abstractmethod
    def temp_path(self, suffix: str = "") -> Path:
        """Caminho novo e único dentro da área temporária."""

    @abstractmethod
    def temp_dir(self) -> Path:
        """Diretório temporário novo e único (frames, WAV...)."""

    @abstractmethod
    def save_from_temp(self, project_id: uuid.UUID, kind: MediaKind, temp_file: Path) -> str:
        """Move o arquivo temporário para o destino definitivo de forma atômica; devolve o caminho relativo."""

    @abstractmethod
    def path_for(self, project_id: uuid.UUID, kind: MediaKind) -> Path:
        """Caminho físico do arquivo (só para uso interno do backend)."""

    @abstractmethod
    def exists(self, project_id: uuid.UUID, kind: MediaKind) -> bool: ...

    @abstractmethod
    def delete_project(self, project_id: uuid.UUID) -> None: ...

    @abstractmethod
    def cleanup(self, existing_ids: set[uuid.UUID], older_than_seconds: int = 24 * 3600) -> dict[str, int]:
        """Remove temporários antigos e pastas de projetos que não existem mais no banco."""

    @staticmethod
    def relative_path(project_id: uuid.UUID, kind: MediaKind) -> str:
        return f"projects/{project_id}/{kind.filename}"
