import asyncio
import time

from fetcher import fetch_all


async def fake_fetch(doc_id: str) -> str:
    await asyncio.sleep(0.05)
    return f"content of {doc_id}"


async def test_fetches_everything():
    result = await fetch_all(["a", "b", "c"], fake_fetch, max_concurrency=3, timeout=1)
    assert result.ok == {"a": "content of a", "b": "content of b", "c": "content of c"}
    assert result.failed == {}


async def test_runs_concurrently():
    start = time.perf_counter()
    await fetch_all([str(i) for i in range(10)], fake_fetch, max_concurrency=10, timeout=1)
    assert time.perf_counter() - start < 0.3, "10 x 50 ms powinno trwać ~50 ms, a nie 500 ms"


async def test_respects_concurrency_limit():
    running = peak = 0

    async def tracked(doc_id: str) -> str:
        nonlocal running, peak
        running += 1
        peak = max(peak, running)
        await asyncio.sleep(0.02)
        running -= 1
        return doc_id

    await fetch_all([str(i) for i in range(12)], tracked, max_concurrency=3, timeout=1)
    assert peak == 3


async def test_timeout_reported():
    async def slow(doc_id: str) -> str:
        await asyncio.sleep(5 if doc_id == "slow" else 0)
        return doc_id

    result = await fetch_all(["fast", "slow"], slow, max_concurrency=2, timeout=0.1)
    assert result.ok == {"fast": "fast"}
    assert result.failed == {"slow": "TimeoutError"}
