from collections.abc import Callable

import httpx
import pytest

from ocr_client import OcrClient

OK = httpx.Response(200, json={"text": "ok", "confidence": 0.5})


class Rec:
    def __init__(self, *responses: httpx.Response | Exception) -> None:
        self.calls = 0
        self.delays: list[float] = []
        self._queue = list(responses)

    async def sleep(self, seconds: float) -> None:
        self.delays.append(seconds)

    def _handle(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        item = self._queue.pop(0) if len(self._queue) > 1 else self._queue[0]
        if isinstance(item, Exception):
            raise item
        return item

    def make(self, **kwargs) -> OcrClient:
        http = httpx.AsyncClient(transport=httpx.MockTransport(self._handle), base_url="https://ocr.test")
        return OcrClient(http, sleep=self.sleep, **kwargs)


async def test_other_4xx_not_retried():
    rec = Rec(httpx.Response(400))
    with pytest.raises(httpx.HTTPStatusError):
        await rec.make().extract("d")
    assert rec.calls == 1
    assert rec.delays == []


async def test_network_error_is_retried():
    rec = Rec(httpx.ConnectError("piątek 15:00"), OK)
    assert (await rec.make().extract("d")).text == "ok"
    assert rec.calls == 2
    assert rec.delays == [0.1]


async def test_network_error_reraised_after_retries():
    rec = Rec(httpx.ConnectError("down"))
    with pytest.raises(httpx.ConnectError):
        await rec.make(max_retries=2).extract("d")
    assert rec.calls == 3


async def test_429_honours_retry_after():
    rec = Rec(httpx.Response(429, headers={"Retry-After": "2"}), httpx.Response(429), OK)
    await rec.make().extract("d")
    assert rec.delays == [2.0, 0.2]


async def test_custom_retry_settings():
    rec = Rec(httpx.Response(502))
    with pytest.raises(httpx.HTTPStatusError):
        await rec.make(max_retries=1, base_delay=1.5).extract("d")
    assert rec.calls == 2
    assert rec.delays == [1.5]


async def test_zero_retries_means_single_attempt():
    rec = Rec(httpx.Response(503))
    with pytest.raises(httpx.HTTPStatusError):
        await rec.make(max_retries=0).extract("d")
    assert rec.calls == 1
