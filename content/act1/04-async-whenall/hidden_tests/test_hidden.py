import asyncio
import time

from fetcher import fetch_all


async def test_exception_does_not_stop_others():
    async def flaky(doc_id: str) -> str:
        if doc_id == "bad":
            raise ConnectionError("boom")
        if doc_id == "worse":
            raise KeyError(doc_id)
        await asyncio.sleep(0.01)
        return doc_id

    result = await fetch_all(["a", "bad", "b", "worse"], flaky, max_concurrency=2, timeout=1)
    assert result.ok == {"a": "a", "b": "b"}
    assert result.failed == {"bad": "ConnectionError", "worse": "KeyError"}


async def test_order_follows_input_not_completion():
    async def reversed_speed(doc_id: str) -> str:
        await asyncio.sleep(0.05 - int(doc_id) * 0.01)
        return doc_id

    result = await fetch_all(["0", "1", "2", "3"], reversed_speed, max_concurrency=4, timeout=1)
    assert list(result.ok) == ["0", "1", "2", "3"]


async def test_empty_input():
    result = await fetch_all([], lambda _: asyncio.sleep(0), max_concurrency=2, timeout=1)
    assert result.ok == {} and result.failed == {}


async def test_timeout_is_per_item_not_total():
    async def medium(doc_id: str) -> str:
        await asyncio.sleep(0.06)
        return doc_id

    start = time.perf_counter()
    result = await fetch_all([str(i) for i in range(4)], medium, max_concurrency=1, timeout=0.1)
    assert len(result.ok) == 4, "każdy dokument trwa 60 ms < 100 ms; czekanie na semafor nie powinno się liczyć do timeoutu"
    assert time.perf_counter() - start >= 0.2
