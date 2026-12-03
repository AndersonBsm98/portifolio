"""Rotas de projetos (contrato §3). A ordem de declaração importa: /projects/drafts antes de /{id}."""

from fastapi import APIRouter, Body, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, sign_media
from app.integrations.storage.base import MediaKind
from app.projects import repository, service
from app.projects.models import Project
from app.projects.schemas import (
    JobAccepted,
    NarrationPublic,
    NarrationRequest,
    NarrationState,
    ProjectCreate,
    ProjectPrivate,
    ProjectPublic,
    ProjectUpdate,
    PublishResponse,
    VideoInfo,
)

router = APIRouter(prefix="/projects", tags=["projects"])

_AUTH = {401: {"description": "UNAUTHORIZED"}}
_NF = {404: {"description": "PROJECT_NOT_FOUND"}}


# --- mapeamento entidade → resposta ----------------------------------------------------------

def _media_url(request: Request, project: Project, kind: MediaKind) -> str:
    """Publicado: URL pública estável (?v= para cache). Rascunho: URL assinada e temporária."""
    base = f"/media/projects/{project.id}/{kind.value}"
    if project.status == "published":
        return f"{base}?v={int(project.updated_at.timestamp())}"
    exp, sig = sign_media(project.id, kind.value, request.app.state.settings)
    return f"{base}?exp={exp}&sig={sig}"


def _urls(request: Request, project: Project) -> dict:
    video = _media_url(request, project, MediaKind.video) if project.video_path else None
    thumb = _media_url(request, project, MediaKind.thumbnail) if project.thumbnail_path else None
    audio = (_media_url(request, project, MediaKind.audio)
             if project.narration_path and project.audio_status == "completed" else None)
    return {"video": video, "thumbnail": thumb, "audio": audio}


def to_public(request: Request, project: Project) -> ProjectPublic:
    urls = _urls(request, project)
    narration = NarrationPublic(text=project.narration_text, audio_url=urls["audio"]) \
        if (project.narration_text or "").strip() else None
    return ProjectPublic(
        id=project.id, icon=project.icon, title=project.title, description=project.description,
        technologies=list(project.technologies or []), technical_spec=project.technical_spec,
        duration_seconds=project.duration_seconds, video_url=urls["video"], thumbnail_url=urls["thumbnail"],
        narration=narration, published_at=project.published_at,
    )


def to_private(request: Request, project: Project, cls=ProjectPrivate, **extra) -> ProjectPrivate:
    urls = _urls(request, project)
    has_video = bool(project.video_path) and project.upload_status not in ("empty", "failed")
    return cls(
        id=project.id, icon=project.icon, title=project.title, description=project.description,
        technologies=list(project.technologies or []), technical_spec=project.technical_spec,
        duration_seconds=project.duration_seconds, video_url=urls["video"], thumbnail_url=urls["thumbnail"],
        narration=NarrationPublic(text=project.narration_text, audio_url=urls["audio"]),
        published_at=project.published_at, status=project.status, upload_status=project.upload_status,
        ai_context=project.ai_context,
        video=VideoInfo(url=urls["video"], size_bytes=project.video_size_bytes,
                        original_filename=project.video_original_filename) if has_video else None,
        narration_status=project.narration_status, narration_error=project.narration_error,
        narration_generated_at=project.narration_generated_at, audio_status=project.audio_status,
        audio_error=project.audio_error, created_at=project.created_at, updated_at=project.updated_at,
        **extra,
    )


def to_state(request: Request, project: Project) -> NarrationState:
    urls = _urls(request, project)
    return NarrationState(
        project_id=project.id, narration_status=project.narration_status, narration_error=project.narration_error,
        narration_started_at=project.narration_started_at, narration_generated_at=project.narration_generated_at,
        prompt_version=project.narration_prompt_version, text=project.narration_text,
        audio_status=project.audio_status, audio_error=project.audio_error, audio_url=urls["audio"],
    )


# --- rotas -----------------------------------------------------------------------------------

@router.get("", response_model=list[ProjectPublic], summary="Listar projetos publicados")
def list_projects(request: Request, db: Session = Depends(get_db)):
    return [to_public(request, p) for p in repository.list_published(db)]


@router.get("/drafts", response_model=list[ProjectPrivate], summary="Listar rascunhos", responses=_AUTH)
def list_drafts(request: Request, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return [to_private(request, p) for p in repository.list_drafts(db)]


@router.get("/{project_id}", response_model=ProjectPrivate | ProjectPublic,
            summary="Detalhe do projeto (público se publicado; completo com token)", responses={**_AUTH, **_NF})
def get_project(project_id: str, request: Request, db: Session = Depends(get_db),
                user=Depends(get_optional_user)):
    project = service.get_or_404(db, service.parse_id(project_id))
    if user is not None:
        return to_private(request, project)
    if project.status != "published":
        raise service.not_found()
    return to_public(request, project)


@router.post("", response_model=ProjectPrivate, status_code=status.HTTP_201_CREATED,
             summary="Criar rascunho", responses={**_AUTH, 422: {"description": "VALIDATION_ERROR"}})
def create_project(body: ProjectCreate, request: Request, response: Response, db: Session = Depends(get_db),
                   user=Depends(get_current_user)):
    project = service.create_project(db, body)
    response.headers["Location"] = f"/projects/{project.id}"
    return to_private(request, project)


_UPLOAD_BODY = {
    "requestBody": {
        "required": True,
        "content": {"multipart/form-data": {"schema": {
            "type": "object", "required": ["file"],
            "properties": {"file": {"type": "string", "format": "binary",
                                    "description": "MP4/H.264, até MAX_VIDEO_SIZE_MB e MAX_VIDEO_DURATION_SECONDS"}},
        }}},
    }
}


@router.post("/{project_id}/video", response_model=ProjectPrivate, summary="Enviar o vídeo do projeto",
             openapi_extra=_UPLOAD_BODY,
             responses={**_AUTH, **_NF, 409: {"description": "UPLOAD_IN_PROGRESS / JOB_IN_PROGRESS"},
                        413: {"description": "VIDEO_TOO_LARGE"}, 415: {"description": "UNSUPPORTED_MEDIA"},
                        422: {"description": "VIDEO_INVALID / VIDEO_TOO_LONG"}})
async def upload_video(project_id: str, request: Request, db: Session = Depends(get_db),
                       user=Depends(get_current_user)):
    app_state = request.app.state
    project = await service.upload_video(request, db, app_state.settings, app_state.storage,
                                         service.parse_id(project_id))
    return to_private(request, project)


@router.post("/{project_id}/narration", response_model=JobAccepted, status_code=status.HTTP_202_ACCEPTED,
             summary="Gerar a apresentação técnica por IA",
             responses={**_AUTH, **_NF,
                        409: {"description": "NARRATION_IN_PROGRESS / NARRATION_EXISTS / PROJECT_PUBLISHED / JOB_IN_PROGRESS"},
                        422: {"description": "VIDEO_REQUIRED"}, 429: {"description": "AI_DAILY_LIMIT"},
                        503: {"description": "AI_UNAVAILABLE"}})
def request_narration(project_id: str, request: Request, response: Response,
                      body: NarrationRequest | None = Body(default=None), db: Session = Depends(get_db),
                      user=Depends(get_current_user)):
    pid = service.parse_id(project_id)
    service.request_narration(db, request.app.state, pid, overwrite=bool(body and body.overwrite))
    url = f"/projects/{pid}/narration"
    response.headers["Location"] = url
    return JobAccepted(project_id=pid, job="narration", status_url=url)


@router.get("/{project_id}/narration", response_model=NarrationState, summary="Estado da narração e do áudio",
            responses={**_AUTH, **_NF})
def get_narration(project_id: str, request: Request, db: Session = Depends(get_db),
                  user=Depends(get_current_user)):
    project = service.narration_state(db, request.app.state.settings, service.parse_id(project_id))
    return to_state(request, project)


@router.post("/{project_id}/narration/audio", response_model=JobAccepted, status_code=status.HTTP_202_ACCEPTED,
             summary="Gerar o áudio da apresentação (opcional)",
             responses={**_AUTH, **_NF, 409: {"description": "AUDIO_IN_PROGRESS / NARRATION_IN_PROGRESS"},
                        422: {"description": "NARRATION_TEXT_REQUIRED"}, 429: {"description": "AI_DAILY_LIMIT"},
                        503: {"description": "TTS_UNAVAILABLE"}})
def request_audio(project_id: str, request: Request, response: Response, db: Session = Depends(get_db),
                  user=Depends(get_current_user)):
    pid = service.parse_id(project_id)
    service.request_audio(db, request.app.state, pid)
    url = f"/projects/{pid}/narration"
    response.headers["Location"] = url
    return JobAccepted(project_id=pid, job="audio", status_url=url)


@router.patch("/{project_id}", response_model=ProjectPrivate, summary="Editar o projeto",
              responses={**_AUTH, **_NF, 409: {"description": "NARRATION_IN_PROGRESS"},
                         422: {"description": "VALIDATION_ERROR"}})
def update_project(project_id: str, body: ProjectUpdate, request: Request, db: Session = Depends(get_db),
                   user=Depends(get_current_user)):
    project = service.update_project(db, request.app.state.settings, service.parse_id(project_id), body)
    return to_private(request, project)


@router.post("/{project_id}/publish", response_model=PublishResponse, summary="Publicar o projeto",
             responses={**_AUTH, **_NF, 409: {"description": "ALREADY_PUBLISHED / JOB_IN_PROGRESS"},
                        422: {"description": "PUBLISH_VALIDATION_FAILED"}})
def publish_project(project_id: str, request: Request, db: Session = Depends(get_db),
                    user=Depends(get_current_user)):
    state = request.app.state
    project, warnings = service.publish_project(db, state.settings, state.storage, service.parse_id(project_id))
    return to_private(request, project, cls=PublishResponse, warnings=warnings)


@router.post("/{project_id}/unpublish", response_model=ProjectPrivate, summary="Despublicar (volta a rascunho)",
             responses={**_AUTH, **_NF})
def unpublish_project(project_id: str, request: Request, db: Session = Depends(get_db),
                      user=Depends(get_current_user)):
    return to_private(request, service.unpublish_project(db, service.parse_id(project_id)))


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Excluir o projeto e seus arquivos",
               responses={**_AUTH, **_NF, 409: {"description": "JOB_IN_PROGRESS / UPLOAD_IN_PROGRESS"}})
def delete_project(project_id: str, request: Request, db: Session = Depends(get_db),
                   user=Depends(get_current_user)):
    state = request.app.state
    service.delete_project(db, state.settings, state.storage, service.parse_id(project_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
