from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ExtractionMode(StrEnum):
    FAST = "fast"
    ACCURATE = "accurate"


class ExtractionRequest(CamelModel):
    document_name: Annotated[str, Field(min_length=1, max_length=200)]
    language: Annotated[str, Field(pattern=r"^[a-z]{2}$")] = "pl"
    min_confidence: Annotated[float, Field(ge=0.0, le=1.0)] = 0.7
    mode: ExtractionMode = ExtractionMode.FAST
    fields: Annotated[list[str], Field(min_length=1)]

    @field_validator("fields")
    @classmethod
    def normalize_fields(cls, fields: list[str]) -> list[str]:
        return list(dict.fromkeys(f.strip().lower() for f in fields))


class ExtractedField(CamelModel):
    name: str
    value: str | None
    confidence: float


class ExtractionResponse(CamelModel):
    document_name: str
    fields: list[ExtractedField]

    def accepted(self, min_confidence: float) -> list[ExtractedField]:
        return [f for f in self.fields if f.confidence >= min_confidence]
