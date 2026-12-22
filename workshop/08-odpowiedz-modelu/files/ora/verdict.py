from pydantic import BaseModel


class Verdict(BaseModel):
    document: int
    fraud: float


def parse_verdict(text: str) -> Verdict:
    return Verdict.model_validate_json(text)
