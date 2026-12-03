"""Senhas (Argon2id), JWT HS256, dependências de autenticação e assinatura de URLs de mídia."""

import base64
import hashlib
import hmac
import time
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, Request
from fastapi.security import HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError

_hasher = PasswordHasher()  # parâmetros padrão Argon2id (RFC 9106, perfil low-memory)

# Hash de uma senha aleatória: usado para gastar o mesmo tempo quando o usuário não existe.
DUMMY_HASH = _hasher.hash(uuid.uuid4().hex)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


# --- JWT -------------------------------------------------------------------------------------

def _unauthorized(message: str = "Autenticação necessária.") -> AppError:
    return AppError("UNAUTHORIZED", 401, message, headers={"WWW-Authenticate": "Bearer"})


def create_access_token(user_id: uuid.UUID, settings) -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": str(user_id), "iat": int(now.timestamp()), "exp": int(expires.timestamp()), "typ": "access"}
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, expires


def decode_access_token(token: str, settings) -> dict:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "iat", "exp"]},
        )
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Sessão expirada. Entre novamente.") from None
    except jwt.PyJWTError:
        raise _unauthorized() from None
    if payload.get("typ") != "access":
        raise _unauthorized()
    try:
        uuid.UUID(str(payload["sub"]))
    except ValueError:
        raise _unauthorized() from None
    return payload


def _bearer_token(request: Request) -> str | None:
    header = request.headers.get("Authorization")
    if header is None:
        return None
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise _unauthorized()
    return token.strip()


def _load_user(token: str, request: Request, db: Session):
    from app.auth.repository import get_by_id  # import local evita ciclo auth ↔ core

    payload = decode_access_token(token, request.app.state.settings)
    user = get_by_id(db, uuid.UUID(payload["sub"]))
    if user is None or not user.is_active:
        raise _unauthorized()
    request.state.token_exp = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
    return user


# Só documenta o esquema Bearer no OpenAPI ("Authorize" no /docs); a validação é feita abaixo.
bearer_scheme = HTTPBearer(auto_error=False, description="JWT obtido em POST /auth/login")


def get_current_user(request: Request, db: Session = Depends(get_db), _doc=Depends(bearer_scheme)):
    token = _bearer_token(request)
    if token is None:
        raise _unauthorized()
    return _load_user(token, request, db)


def get_optional_user(request: Request, db: Session = Depends(get_db), _doc=Depends(bearer_scheme)):
    """Sem cabeçalho → None (modo público). Cabeçalho presente e inválido → 401."""
    token = _bearer_token(request)
    if token is None:
        return None
    return _load_user(token, request, db)


# --- URLs de mídia assinadas -----------------------------------------------------------------

def _media_mac(key: str, project_id: str, kind: str, exp: int) -> str:
    message = f"{project_id}|{kind}|{exp}".encode()
    digest = hmac.new(key.encode(), message, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def sign_media(project_id: uuid.UUID, kind: str, settings, ttl_minutes: int | None = None) -> tuple[int, str]:
    ttl = ttl_minutes if ttl_minutes is not None else settings.MEDIA_URL_TTL_MINUTES
    exp = int(time.time()) + ttl * 60
    return exp, _media_mac(settings.MEDIA_SIGNING_KEY, str(project_id), kind, exp)


def verify_media_signature(project_id: uuid.UUID, kind: str, exp: int | None, sig: str | None, settings) -> bool:
    if exp is None or not sig:
        return False
    if exp < int(time.time()):
        return False
    expected = _media_mac(settings.MEDIA_SIGNING_KEY, str(project_id), kind, exp)
    return hmac.compare_digest(expected, sig)
