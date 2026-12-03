import uuid
from datetime import date
from typing import Annotated
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator


def _text(limit: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=limit)]


class CertificationInput(BaseModel):
    """Corpo de POST e PUT; opcional ausente equivale a null."""

    model_config = ConfigDict(extra="forbid")

    name: _text(120)
    issued: Annotated[str, StringConstraints(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")]
    credential_url: _text(500) | None = None
    issuer: _text(120) | None = None
    type: _text(120) | None = None

    @field_validator("issued")
    @classmethod
    def _year_range(cls, value: str) -> str:
        if not 1950 <= int(value[:4]) <= 2100:
            raise ValueError("ano deve ficar entre 1950 e 2100")
        return value

    @field_validator("credential_url")
    @classmethod
    def _https_only(cls, value: str | None) -> str | None:
        if value is not None:
            parts = urlsplit(value)
            if parts.scheme != "https" or not parts.hostname:
                raise ValueError("use um link https://")
        return value

    def columns(self) -> dict:
        values = self.model_dump(exclude={"issued"})
        return {**values, "issued_on": date(int(self.issued[:4]), int(self.issued[5:]), 1)}


class CertificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    issued: str
    credential_url: str | None
    issuer: str | None
    type: str | None
