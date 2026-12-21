from enum import StrEnum

from pydantic import BaseModel


class ExtractionMode(StrEnum):
    FAST = "fast"
    ACCURATE = "accurate"


class ExtractionRequest(BaseModel):
    # TODO: document_name, language="pl", min_confidence=0.7, mode=FAST, fields
    pass


class ExtractedField(BaseModel):
    # TODO: name, value (może być None), confidence
    pass


class ExtractionResponse(BaseModel):
    # TODO: document_name, fields: list[ExtractedField]

    def accepted(self, min_confidence: float) -> list[ExtractedField]:
        raise NotImplementedError
