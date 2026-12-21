import asyncio
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field

Fetch = Callable[[str], Awaitable[str]]


@dataclass
class BatchResult:
    ok: dict[str, str] = field(default_factory=dict)
    failed: dict[str, str] = field(default_factory=dict)


async def fetch_all(ids: Sequence[str], fetch: Fetch, max_concurrency: int, timeout: float) -> BatchResult:
    gate = asyncio.Semaphore(max_concurrency)

    async def one(doc_id: str) -> str | BaseException:
        async with gate:
            try:
                async with asyncio.timeout(timeout):
                    return await fetch(doc_id)
            except Exception as exc:
                return exc

    outcomes = await asyncio.gather(*(one(i) for i in ids))
    result = BatchResult()
    for doc_id, outcome in zip(ids, outcomes):
        if isinstance(outcome, BaseException):
            result.failed[doc_id] = type(outcome).__name__
        else:
            result.ok[doc_id] = outcome
    return result
