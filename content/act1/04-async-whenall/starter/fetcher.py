from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field

Fetch = Callable[[str], Awaitable[str]]


@dataclass
class BatchResult:
    ok: dict[str, str] = field(default_factory=dict)
    failed: dict[str, str] = field(default_factory=dict)


async def fetch_all(ids: Sequence[str], fetch: Fetch, max_concurrency: int, timeout: float) -> BatchResult:
    raise NotImplementedError
