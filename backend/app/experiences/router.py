"""Trajetória: leitura pública; criar e excluir exigem o proprietário logado."""

import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import get_current_user
from app.experiences.models import Experience
from app.experiences.schemas import ExperienceCreate, ExperienceOut

router = APIRouter(prefix="/experiences", tags=["experiences"])

_AUTH = {401: {"description": "UNAUTHORIZED"}}


@router.get("", response_model=list[ExperienceOut], summary="Listar a trajetória (atual primeiro, depois as mais novas)")
def list_experiences(db: Session = Depends(get_db)):
    return db.scalars(select(Experience).order_by(Experience.current.desc(), Experience.created_at.desc())).all()


@router.post("", response_model=ExperienceOut, status_code=status.HTTP_201_CREATED, summary="Adicionar item",
             responses=_AUTH, dependencies=[Depends(get_current_user)])
def create_experience(body: ExperienceCreate, db: Session = Depends(get_db)):
    if body.current:  # só um item é a posição atual
        db.execute(update(Experience).where(Experience.current).values(current=False))
    item = Experience(**body.model_dump())
    db.add(item)
    db.flush()
    return item


@router.delete("/{experience_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Excluir item",
               responses={**_AUTH, 404: {"description": "EXPERIENCE_NOT_FOUND"}},
               dependencies=[Depends(get_current_user)])
def delete_experience(experience_id: uuid.UUID, db: Session = Depends(get_db)):
    item = db.get(Experience, experience_id)
    if item is None:
        raise AppError("EXPERIENCE_NOT_FOUND", 404, "Item não encontrado. Ele pode já ter sido excluído.")
    db.delete(item)
    db.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
