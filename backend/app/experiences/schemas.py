import uuid
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

Kind = Literal["work", "education"]


def _text(limit: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=limit)]


class ExperienceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Kind
    period: _text(80)
    title: _text(120)
    organization: _text(120)
    location: _text(120) | None = None
    summary: _text(500)
    current: bool = False


class ExperienceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: Kind
    period: str
    title: str
    organization: str
    location: str | None
    summary: str
    current: bool
