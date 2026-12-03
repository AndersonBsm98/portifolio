import logging
import os
import shutil
import time
import uuid
from pathlib import Path

from app.integrations.storage.base import MediaKind, MediaStorage

logger = logging.getLogger("nocturne.storage")


class LocalMediaStorage(MediaStorage):
    def __init__(self, root: Path) -> None:
        self.root = Path(root).resolve()
        self.projects_dir = self.root / "projects"
        self.temp_root = self.root / "temp"
        self.projects_dir.mkdir(parents=True, exist_ok=True)
        self.temp_root.mkdir(parents=True, exist_ok=True)

    def _safe(self, path: Path) -> Path:
        resolved = path.resolve()
        if not resolved.is_relative_to(self.root):
            raise ValueError("caminho fora do STORAGE_ROOT")
        return resolved

    def _project_dir(self, project_id: uuid.UUID) -> Path:
        # Só aceita UUID de verdade: nenhum dado do usuário entra no caminho.
        if not isinstance(project_id, uuid.UUID):
            project_id = uuid.UUID(str(project_id))
        return self._safe(self.projects_dir / str(project_id))

    def temp_path(self, suffix: str = "") -> Path:
        return self._safe(self.temp_root / f"{uuid.uuid4().hex}{suffix}")

    def temp_dir(self) -> Path:
        path = self._safe(self.temp_root / uuid.uuid4().hex)
        path.mkdir(parents=True)
        return path

    def path_for(self, project_id: uuid.UUID, kind: MediaKind) -> Path:
        return self._safe(self._project_dir(project_id) / MediaKind(kind).filename)

    def save_from_temp(self, project_id: uuid.UUID, kind: MediaKind, temp_file: Path) -> str:
        temp_file = self._safe(Path(temp_file))
        target = self.path_for(project_id, kind)
        target.parent.mkdir(parents=True, exist_ok=True)
        os.replace(temp_file, target)  # atômico: temp/ e projects/ estão no mesmo volume
        return self.relative_path(project_id, MediaKind(kind))

    def exists(self, project_id: uuid.UUID, kind: MediaKind) -> bool:
        return self.path_for(project_id, kind).is_file()

    def delete_project(self, project_id: uuid.UUID) -> None:
        directory = self._project_dir(project_id)
        if directory.exists():
            shutil.rmtree(directory)

    def cleanup(self, existing_ids: set[uuid.UUID], older_than_seconds: int = 24 * 3600) -> dict[str, int]:
        removed = {"temp": 0, "orphans": 0}
        limit = time.time() - older_than_seconds
        for entry in self.temp_root.iterdir():
            try:
                if entry.stat().st_mtime < limit:
                    shutil.rmtree(entry) if entry.is_dir() else entry.unlink()
                    removed["temp"] += 1
            except OSError:
                logger.warning("temp_cleanup_failed entry=%s", entry.name)
        existing = {str(i) for i in existing_ids}
        for entry in self.projects_dir.iterdir():
            if not entry.is_dir():
                continue
            try:
                uuid.UUID(entry.name)
            except ValueError:
                continue  # nunca remove o que não foi criado pelo backend
            if entry.name not in existing:
                try:
                    shutil.rmtree(entry)
                    removed["orphans"] += 1
                    logger.info("orphan_media_dir_removed project_id=%s", entry.name)
                except OSError:
                    logger.warning("orphan_media_dir_cleanup_failed project_id=%s", entry.name)
        return removed
