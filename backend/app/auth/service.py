"""Login com rate limit em memória e resposta idêntica para qualquer falha."""

import logging
import math
import threading
import time
from collections import defaultdict, deque

from sqlalchemy.orm import Session

from app.auth import repository
from app.core.exceptions import AppError
from app.core.security import DUMMY_HASH, create_access_token, hash_password, needs_rehash, verify_password

logger = logging.getLogger("nocturne.auth")

INVALID_CREDENTIALS_MESSAGE = "Usuário ou senha inválidos."
IP_MAX_ATTEMPTS = 20
WINDOW_SECONDS = 15 * 60


def mask_username(username: str) -> str:
    return (username[:2] + "***") if len(username) > 2 else "***"


class LoginRateLimiter:
    """Contador em memória (1 processo). Zera quando o processo reinicia: limitação aceita no plano."""

    def __init__(self, max_attempts: int, lockout_minutes: int, ip_max_attempts: int = IP_MAX_ATTEMPTS,
                 window_seconds: int = WINDOW_SECONDS, clock=time.monotonic) -> None:
        self.max_attempts = max_attempts
        self.ip_max_attempts = ip_max_attempts
        self.window = window_seconds
        self.lockout = lockout_minutes * 60
        self.clock = clock
        self._failures: dict[str, deque[float]] = defaultdict(deque)
        self._locked_until: dict[str, float] = {}
        self._lock = threading.Lock()

    def _keys(self, username: str, ip: str) -> list[tuple[str, int]]:
        return [(f"user:{username.lower()}", self.max_attempts), (f"ip:{ip}", self.ip_max_attempts)]

    def check(self, username: str, ip: str) -> None:
        now = self.clock()
        with self._lock:
            for key, _ in self._keys(username, ip):
                until = self._locked_until.get(key)
                if until and until > now:
                    retry = math.ceil(until - now)
                    raise AppError(
                        "TOO_MANY_ATTEMPTS", 429,
                        f"Muitas tentativas. Tente novamente em {math.ceil(retry / 60)} minuto(s).",
                        headers={"Retry-After": str(retry)},
                    )

    def register_failure(self, username: str, ip: str) -> bool:
        """Registra a falha e devolve True se ela causou um bloqueio."""
        now = self.clock()
        locked = False
        with self._lock:
            for key, limit in self._keys(username, ip):
                failures = self._failures[key]
                failures.append(now)
                while failures and failures[0] < now - self.window:
                    failures.popleft()
                if len(failures) >= limit:
                    self._locked_until[key] = now + self.lockout
                    failures.clear()
                    locked = True
        return locked

    def register_success(self, username: str) -> None:
        with self._lock:
            key = f"user:{username.lower()}"
            self._failures.pop(key, None)
            self._locked_until.pop(key, None)


def _invalid() -> AppError:
    return AppError("INVALID_CREDENTIALS", 401, INVALID_CREDENTIALS_MESSAGE, headers={"WWW-Authenticate": "Bearer"})


def authenticate(db: Session, limiter: LoginRateLimiter, settings, username: str, password: str, ip: str):
    limiter.check(username, ip)
    user = repository.get_by_username(db, username)
    if user is None:
        verify_password(DUMMY_HASH, password)  # mesmo custo de tempo que um usuário real
        valid = False
    else:
        valid = verify_password(user.password_hash, password) and user.is_active

    if not valid:
        locked = limiter.register_failure(username, ip)
        logger.warning("%s user=%s ip=%s", "login_locked" if locked else "login_failure",
                       mask_username(username), ip)
        raise _invalid()

    limiter.register_success(username)
    if needs_rehash(user.password_hash):
        repository.update_password_hash(db, user.id, hash_password(password))
    token, expires = create_access_token(user.id, settings)
    logger.info("login_success user=%s ip=%s", mask_username(username), ip)
    return token, expires
