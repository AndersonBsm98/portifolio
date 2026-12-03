"""Entrega de mídia com HTTP Range. Publicado: público. Rascunho: só com URL assinada (senão 404)."""

import re

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import verify_media_signature
from app.integrations.storage.base import MediaKind
from app.projects import repository, service

router = APIRouter(prefix="/media", tags=["media"])

_RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")


def _not_found() -> AppError:
    return AppError("PROJECT_NOT_FOUND", 404, "Mídia não encontrada.")


@router.get("/projects/{project_id}/{kind}", summary="Vídeo, áudio ou capa do projeto (suporta Range)",
            responses={206: {"description": "Partial Content"}, 404: {"description": "Não encontrado"},
                       416: {"description": "RANGE_NOT_SATISFIABLE"}})
def get_media(project_id: str, kind: str, request: Request, exp: int | None = Query(default=None),
              sig: str | None = Query(default=None), db: Session = Depends(get_db)):
    try:
        media_kind = MediaKind(kind)
    except ValueError:
        raise _not_found() from None
    pid = service.parse_id(project_id)
    project = repository.get(db, pid)
    if project is None:
        raise _not_found()

    published = project.status == "published"
    if not published and not verify_media_signature(pid, media_kind.value, exp, sig, request.app.state.settings):
        raise _not_found()
    if media_kind is MediaKind.audio and project.audio_status != "completed":
        raise _not_found()

    storage = request.app.state.storage
    path = storage.path_for(pid, media_kind)
    if not path.is_file():
        raise _not_found()

    size = path.stat().st_size
    range_header = request.headers.get("range")
    if range_header:
        match = _RANGE.match(range_header.strip())
        start = match and match.group(1)
        if not match or (start and int(start) >= size) or (not start and not match.group(2)):
            raise AppError("RANGE_NOT_SATISFIABLE", 416, "Intervalo inválido.",
                           headers={"Content-Range": f"bytes */{size}"})

    cache = "public, max-age=3600" if published else "private, no-store"
    return FileResponse(path, media_type=media_kind.content_type,
                        headers={"Cache-Control": cache, "Accept-Ranges": "bytes"})
