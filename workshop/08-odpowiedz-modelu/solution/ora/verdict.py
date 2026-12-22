from pydantic import BaseModel, Field, ValidationError


class Verdict(BaseModel):
    document: int
    fraud: float = Field(ge=0, le=1)


def parse_verdict(text: str) -> Verdict | None:
    try:
        return Verdict.model_validate_json(text)
    except ValidationError:
        return None
