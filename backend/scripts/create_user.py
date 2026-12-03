"""Cria a conta do proprietário (não existe rota pública de cadastro).

Uso (na pasta backend, com o venv ativo):
    python scripts/create_user.py

Conecta com MIGRATION_DATABASE_URL (role de migração/administração, com INSERT em private.users),
lida do ambiente ou de backend/.env. O role da aplicação (nocturne_api) não tem INSERT nessa tabela.
A senha é lida sem eco, duas vezes, e nunca aceita por argumento de linha de comando.
"""

import getpass
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic_settings import BaseSettings, SettingsConfigDict  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.auth import repository  # noqa: E402
from app.auth.schemas import USERNAME_PATTERN  # noqa: E402
from app.core.database import build_engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402

MIN_PASSWORD = 12
BACKEND_DIR = Path(__file__).resolve().parents[1]


class _ScriptSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")
    MIGRATION_DATABASE_URL: str = ""


class UserCreationError(ValueError):
    pass


def validate_username(username: str) -> str:
    username = username.strip()
    if not (3 <= len(username) <= 100) or not re.fullmatch(USERNAME_PATTERN, username):
        raise UserCreationError("Usuário inválido: 3–100 caracteres, apenas letras, números, '.', '_' e '-'.")
    return username


def validate_password(password: str, confirmation: str) -> str:
    if len(password) < MIN_PASSWORD:
        raise UserCreationError(f"A senha precisa ter pelo menos {MIN_PASSWORD} caracteres.")
    if password != confirmation:
        raise UserCreationError("As senhas não conferem.")
    return password


def create_owner(db_url: str, username: str, password: str) -> None:
    engine = build_engine(db_url)
    try:
        with sessionmaker(bind=engine)() as session:
            if repository.get_by_username(session, username) is not None:
                raise UserCreationError("Já existe um usuário com esse nome.")
            repository.create(session, username, hash_password(password))
            session.commit()
    finally:
        engine.dispose()


def main() -> int:
    if len(sys.argv) > 1:
        print("Este script não aceita argumentos (a senha nunca vai na linha de comando).", file=sys.stderr)
        return 2
    db_url = _ScriptSettings().MIGRATION_DATABASE_URL
    if not db_url:
        print("Defina MIGRATION_DATABASE_URL (role de migração) no ambiente ou em backend/.env.", file=sys.stderr)
        return 2
    try:
        username = validate_username(input("Usuário: "))
        password = validate_password(getpass.getpass("Senha: "), getpass.getpass("Confirme a senha: "))
        create_owner(db_url, username, password)
    except UserCreationError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except Exception as exc:  # não expõe URL nem detalhes de conexão
        print(f"Falha ao criar o usuário ({type(exc).__name__}).", file=sys.stderr)
        return 1
    print(f"Usuário '{username}' criado.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
