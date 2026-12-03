"""Certificações do proprietário: public.certifications, migração 0005."""

import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, String, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.projects.models import Base


class Certification(Base):
    __tablename__ = "certifications"
    __table_args__ = (
        CheckConstraint("EXTRACT(DAY FROM issued_on) = 1", name="certifications_issued_on_day_check"),
        {"schema": "public"},
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    issued_on: Mapped[date] = mapped_column(Date, nullable=False)  # mês e ano: sempre dia 1
    credential_url: Mapped[str | None] = mapped_column(String(500))
    issuer: Mapped[str | None] = mapped_column(String(120))
    type: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    @property
    def issued(self) -> str:
        return self.issued_on.strftime("%Y-%m")
