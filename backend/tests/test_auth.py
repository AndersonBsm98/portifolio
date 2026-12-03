import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy import text

from app.auth.service import INVALID_CREDENTIALS_MESSAGE, LoginRateLimiter
from app.core.security import needs_rehash, verify_password
from tests.conftest import SECRET


def _login(client, username, password, **kwargs):
    return client.post("/auth/login", json={"username": username, "password": password}, **kwargs)


def test_login_success(client, owner):
    response = _login(client, *owner)
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer" and body["expires_in"] == 7200
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["username"] == "anderson"


def test_username_is_case_insensitive(client, owner):
    assert _login(client, "ANDERSON", owner[1]).status_code == 200


@pytest.mark.parametrize("case", ["wrong_password", "unknown_user", "inactive"])
def test_failures_have_identical_response(client, owner, clean_db, case):
    if case == "inactive":
        with clean_db.begin() as conn:
            conn.execute(text("UPDATE private.users SET is_active = false"))
        response = _login(client, *owner)
    elif case == "unknown_user":
        response = _login(client, "ninguem", "qualquer-senha-longa")
    else:
        response = _login(client, owner[0], "senha-errada-123")
    assert response.status_code == 401
    assert response.json() == {"error": {"code": "INVALID_CREDENTIALS", "message": INVALID_CREDENTIALS_MESSAGE}}


def test_lockout_after_five_failures(client, owner):
    for _ in range(5):
        assert _login(client, owner[0], "errada-errada").status_code == 401
    locked = _login(client, *owner)
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "TOO_MANY_ATTEMPTS"
    assert int(locked.headers["Retry-After"]) > 0


def test_ip_lockout():
    clock = [0.0]
    limiter = LoginRateLimiter(5, 15, ip_max_attempts=20, clock=lambda: clock[0])
    for i in range(20):
        limiter.register_failure(f"user{i}", "10.0.0.1")
    with pytest.raises(Exception) as exc:
        limiter.check("outro", "10.0.0.1")
    assert exc.value.code == "TOO_MANY_ATTEMPTS"
    clock[0] += 15 * 60 + 1
    limiter.check("outro", "10.0.0.1")  # liberado depois do bloqueio


def _token(sub, **overrides):
    now = datetime.now(timezone.utc)
    payload = {"sub": str(sub), "iat": int(now.timestamp()), "exp": int((now + timedelta(minutes=5)).timestamp()),
               "typ": "access", **overrides}
    return jwt.encode(payload, overrides.pop("_key", SECRET), algorithm="HS256")


def _user_id(clean_db):
    with clean_db.connect() as conn:
        return conn.execute(text("SELECT id FROM private.users")).scalar()


@pytest.mark.parametrize("variant", ["garbage", "wrong_key", "wrong_typ", "expired", "unknown_sub", "no_bearer"])
def test_invalid_tokens(client, owner, clean_db, variant):
    uid = _user_id(clean_db)
    past = int((datetime.now(timezone.utc) - timedelta(minutes=1)).timestamp())
    header = {
        "garbage": "Bearer abc.def.ghi",
        "wrong_key": "Bearer " + jwt.encode({"sub": str(uid), "iat": 1, "exp": 9999999999, "typ": "access"},
                                            "y" * 48, algorithm="HS256"),
        "wrong_typ": "Bearer " + _token(uid, typ="refresh"),
        "expired": "Bearer " + _token(uid, exp=past),
        "unknown_sub": "Bearer " + _token(uuid.uuid4()),
        "no_bearer": "Token xyz",
    }[variant]
    response = client.get("/auth/me", headers={"Authorization": header})
    assert response.status_code == 401
    assert response.headers.get("WWW-Authenticate") == "Bearer"


def test_missing_token(client):
    assert client.get("/auth/me").status_code == 401


def test_user_deactivated_after_token_issued(client, auth, clean_db):
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE private.users SET is_active = false"))
    assert client.get("/auth/me", headers=auth).status_code == 401


def test_rehash_on_login_when_parameters_change(client, owner, clean_db):
    from argon2 import PasswordHasher

    weak = PasswordHasher(time_cost=1, memory_cost=8192, parallelism=1).hash(owner[1])
    with clean_db.begin() as conn:
        conn.execute(text("UPDATE private.users SET password_hash = :h"), {"h": weak})
    assert needs_rehash(weak)
    assert _login(client, *owner).status_code == 200
    with clean_db.connect() as conn:
        new_hash = conn.execute(text("SELECT password_hash FROM private.users")).scalar()
    assert new_hash != weak and not needs_rehash(new_hash) and verify_password(new_hash, owner[1])


def test_create_user_script(clean_db):
    from scripts import create_user
    from tests.conftest import TEST_DB_URL

    with pytest.raises(create_user.UserCreationError):
        create_user.validate_password("curta", "curta")
    with pytest.raises(create_user.UserCreationError):
        create_user.validate_password("senha-longa-123", "outra-senha-123")
    with pytest.raises(create_user.UserCreationError):
        create_user.validate_username("nome com espaço")
    create_user.create_owner(TEST_DB_URL, "dono", "senha-longa-123")
    with pytest.raises(create_user.UserCreationError):
        create_user.create_owner(TEST_DB_URL, "DONO", "senha-longa-123")
    with clean_db.connect() as conn:
        stored = conn.execute(text("SELECT password_hash FROM private.users WHERE username = 'dono'")).scalar()
    assert stored.startswith("$argon2id$") and verify_password(stored, "senha-longa-123")


def test_create_user_refuses_cli_arguments(monkeypatch, capsys):
    from scripts import create_user

    monkeypatch.setattr("sys.argv", ["create_user.py", "--password", "x"])
    assert create_user.main() == 2
