"""Certificações: leitura pública; criar, editar e excluir exigem o proprietário logado (feature 007)."""

import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.certifications.models import Certification
from app.certifications.schemas import CertificationInput, CertificationOut
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import get_current_user

router = APIRouter(prefix="/certifications", tags=["certifications"])

_OWNER = [Depends(get_current_user)]
_AUTH = {401: {"description": "UNAUTHORIZED"}}
_NF = {404: {"description": "CERTIFICATION_NOT_FOUND"}}


def _not_found() -> AppError:
    return AppError("CERTIFICATION_NOT_FOUND", 404, "Certificação não encontrada. Ela pode já ter sido excluída.")


@router.get("", response_model=list[CertificationOut], summary="Listar certificações (emissão mais recente primeiro)")
def list_certifications(db: Session = Depends(get_db)):
    return db.scalars(select(Certification).order_by(
        Certification.issued_on.desc(), Certification.created_at.desc(), Certification.id)).all()


@router.post("", response_model=CertificationOut, status_code=status.HTTP_201_CREATED,
             summary="Adicionar certificação", responses=_AUTH, dependencies=_OWNER)
def create_certification(body: CertificationInput, db: Session = Depends(get_db)):
    item = Certification(**body.columns())
    db.add(item)
    db.flush()
    return item


@router.put("/{certification_id}", response_model=CertificationOut, summary="Editar certificação",
            responses={**_AUTH, **_NF}, dependencies=_OWNER)
def update_certification(certification_id: uuid.UUID, body: CertificationInput, db: Session = Depends(get_db)):
    item = db.scalars(update(Certification).where(Certification.id == certification_id)
                      .values(**body.columns(), updated_at=func.now()).returning(Certification)).one_or_none()
    if item is None:
        raise _not_found()
    return item


@router.delete("/{certification_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Excluir certificação",
               responses={**_AUTH, **_NF}, dependencies=_OWNER)
def delete_certification(certification_id: uuid.UUID, db: Session = Depends(get_db)):
    deleted = db.scalars(delete(Certification).where(Certification.id == certification_id)
                         .returning(Certification.id)).one_or_none()
    if deleted is None:
        raise _not_found()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
