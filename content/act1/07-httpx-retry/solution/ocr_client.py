import asyncio
from collections.abc import Awaitable, Callable

import httpx
from pydantic import BaseModel

Sleep = Callable[[float], Awaitable[None]]


class OcrResult(BaseModel):
    text: str
    confidence: float


class DocumentNotFound(Exception):
    def __init__(self, document_id: str) -> None:
        super().__init__(f"document not found: {document_id}")
        self.document_id = document_id


def _is_retryable(response: httpx.Response) -> bool:
    return response.status_code >= 500 or response.status_code == 429


def _retry_after(response: httpx.Response) -> float | None:
    """Retry-After w sekundach. Format z datą HTTP ignorujemy i wracamy do backoffu."""
    value = response.headers.get("retry-after")
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


class OcrClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        max_retries: int = 3,
        base_delay: float = 0.1,
        sleep: Sleep = asyncio.sleep,
    ) -> None:
        self._http = http
        self._max_retries = max_retries
        self._base_delay = base_delay
        self._sleep = sleep

    async def extract(self, document_id: str) -> OcrResult:
        response = await self._post_with_retry("/v1/extract", {"document_id": document_id})
        if response.status_code == httpx.codes.NOT_FOUND:
            raise DocumentNotFound(document_id)
        response.raise_for_status()
        return OcrResult.model_validate(response.json())

    async def _post_with_retry(self, url: str, payload: dict[str, str]) -> httpx.Response:
        for attempt in range(self._max_retries + 1):
            is_last = attempt == self._max_retries
            backoff = self._base_delay * 2**attempt
            try:
                response = await self._http.post(url, json=payload)
            except httpx.TransportError:
                if is_last:
                    raise  # gołe `raise` zachowuje oryginalny traceback, jak `throw;` w C#
                await self._sleep(backoff)
                continue
            if not _is_retryable(response) or is_last:
                return response
            await self._sleep(_retry_after(response) or backoff)
        raise AssertionError("unreachable: the last attempt always returns or raises")
