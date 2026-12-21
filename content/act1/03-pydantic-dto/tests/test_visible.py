import pytest
from pydantic import ValidationError

from dto import ExtractedField, ExtractionMode, ExtractionRequest, ExtractionResponse


def test_parses_camel_case_json():
    req = ExtractionRequest.model_validate_json(
        '{"documentName": "faktura.pdf", "minConfidence": 0.9, "mode": "accurate", "fields": ["nip"]}'
    )
    assert req.document_name == "faktura.pdf"
    assert req.min_confidence == 0.9
    assert req.mode is ExtractionMode.ACCURATE


def test_defaults():
    req = ExtractionRequest.model_validate({"documentName": "a.pdf", "fields": ["kwota"]})
    assert (req.language, req.min_confidence, req.mode) == ("pl", 0.7, ExtractionMode.FAST)


@pytest.mark.parametrize("bad", [
    {"documentName": "", "fields": ["x"]},
    {"documentName": "a", "fields": ["x"], "minConfidence": 1.5},
    {"documentName": "a", "fields": ["x"], "language": "POL"},
    {"documentName": "a", "fields": []},
])
def test_rejects_invalid(bad):
    with pytest.raises(ValidationError):
        ExtractionRequest.model_validate(bad)


def test_accepted_filters_by_confidence():
    resp = ExtractionResponse(document_name="a", fields=[
        ExtractedField(name="nip", value="123", confidence=0.95),
        ExtractedField(name="kwota", value=None, confidence=0.4),
    ])
    assert [f.name for f in resp.accepted(0.7)] == ["nip"]
