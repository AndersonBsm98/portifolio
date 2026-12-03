from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.auth import service
from app.auth.schemas import LoginRequest, MeResponse, TokenResponse
from app.core.database import get_db
from app.core.security import get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

_ERRORS = {401: {"description": "INVALID_CREDENTIALS"}, 422: {"description": "VALIDATION_ERROR"},
           429: {"description": "TOO_MANY_ATTEMPTS (com Retry-After)"}}


@router.post("/login", response_model=TokenResponse, summary="Entrar com usuário e senha", responses=_ERRORS)
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    settings = request.app.state.settings
    ip = request.client.host if request.client else "unknown"
    token, _ = service.authenticate(db, request.app.state.login_limiter, settings, body.username, body.password, ip)
    return TokenResponse(access_token=token, expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)


@router.get("/me", response_model=MeResponse, summary="Validar o token e obter o usuário",
            responses={401: {"description": "UNAUTHORIZED"}})
def me(request: Request, user=Depends(get_current_user)) -> MeResponse:
    return MeResponse(id=user.id, username=user.username, expires_at=request.state.token_exp)
