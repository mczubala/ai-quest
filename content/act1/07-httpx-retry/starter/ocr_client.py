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


class OcrClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        max_retries: int = 3,
        base_delay: float = 0.1,
        sleep: Sleep = asyncio.sleep,
    ) -> None:
        raise NotImplementedError

    async def extract(self, document_id: str) -> OcrResult:
        raise NotImplementedError
