import uuid

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.projects.models import User


def get_by_username(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.username) == username.lower()))


def get_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def create(db: Session, username: str, password_hash: str) -> User:
    user = User(username=username, password_hash=password_hash, is_active=True)
    db.add(user)
    db.flush()
    return user


def update_password_hash(db: Session, user_id: uuid.UUID, password_hash: str) -> None:
    db.execute(
        update(User).where(User.id == user_id).values(password_hash=password_hash, updated_at=func.now())
    )
