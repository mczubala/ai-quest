import json

import httpx
import pytest

from ocr_client import DocumentNotFound, OcrClient, OcrResult


class FakeOcr:
    """Fałszywy dostawca OCR: zwraca kolejne odpowiedzi ze skryptu (ostatnia się powtarza)
    i zapisuje żądania oraz przerwy, żeby test mógł sprawdzić, co zrobił klient."""

    def __init__(self, *script: httpx.Response) -> None:
        self.script = list(script)
        self.requests: list[httpx.Request] = []
        self.delays: list[float] = []

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        return self.script.pop(0) if len(self.script) > 1 else self.script[0]

    async def sleep(self, seconds: float) -> None:
        self.delays.append(seconds)

    def client(self) -> OcrClient:
        http = httpx.AsyncClient(transport=httpx.MockTransport(self.handle), base_url="https://ocr.test")
        return OcrClient(http, sleep=self.sleep)


def ok() -> httpx.Response:
    return httpx.Response(200, json={"text": "Faktura VAT 1/2026", "confidence": 0.97})


async def test_extract_posts_json_and_parses_result():
    fake = FakeOcr(ok())
    result = await fake.client().extract("doc-1")
    assert result == OcrResult(text="Faktura VAT 1/2026", confidence=0.97)
    request = fake.requests[0]
    assert request.method == "POST"
    assert request.url.path == "/v1/extract"
    assert json.loads(request.content) == {"document_id": "doc-1"}


async def test_retries_503_with_exponential_backoff():
    fake = FakeOcr(httpx.Response(503), httpx.Response(503), ok())
    assert (await fake.client().extract("doc-1")).confidence == 0.97
    assert len(fake.requests) == 3
    assert fake.delays == [0.1, 0.2]


async def test_404_is_domain_error_without_retry():
    fake = FakeOcr(httpx.Response(404))
    with pytest.raises(DocumentNotFound) as exc:
        await fake.client().extract("ghost")
    assert exc.value.document_id == "ghost"
    assert len(fake.requests) == 1


async def test_gives_up_after_max_retries():
    fake = FakeOcr(httpx.Response(500))
    with pytest.raises(httpx.HTTPStatusError):
        await fake.client().extract("doc-1")
    assert len(fake.requests) == 4
    assert fake.delays == [0.1, 0.2, 0.4]
