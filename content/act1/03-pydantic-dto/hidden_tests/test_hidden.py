import json

from dto import ExtractedField, ExtractionRequest, ExtractionResponse


def test_fields_normalized_and_deduplicated():
    req = ExtractionRequest.model_validate({"documentName": "a", "fields": [" NIP ", "kwota", "nip", "Data"]})
    assert req.fields == ["nip", "kwota", "data"]


def test_dump_uses_camel_case():
    resp = ExtractionResponse(document_name="a.pdf", fields=[ExtractedField(name="nip", value="1", confidence=1.0)])
    data = json.loads(resp.model_dump_json(by_alias=True))
    assert data == {"documentName": "a.pdf", "fields": [{"name": "nip", "value": "1", "confidence": 1.0}]}


def test_snake_case_also_accepted_in_python_code():
    req = ExtractionRequest(document_name="a", fields=["x"])
    assert req.document_name == "a"


def test_threshold_is_inclusive():
    resp = ExtractionResponse(document_name="a", fields=[ExtractedField(name="x", value="1", confidence=0.7)])
    assert len(resp.accepted(0.7)) == 1


def test_value_can_be_null_in_json():
    resp = ExtractionResponse.model_validate_json(
        '{"documentName": "a", "fields": [{"name": "x", "value": null, "confidence": 0.1}]}')
    assert resp.fields[0].value is None
