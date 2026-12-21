"""TokenTill billing. Działa na produkcji. Niestety."""

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from decimal import Decimal

PRICE_PER_1K = {
    "haiku": Decimal("0.001"),
    "sonnet": Decimal("0.003"),
    "opus": Decimal("0.015"),
}


@dataclass(frozen=True)
class Usage:
    customer: str
    model: str
    tokens: int


@dataclass(frozen=True)
class Summary:
    total_tokens: int
    biggest: int


def cost(usage: Usage) -> Decimal:
    """Dokładny koszt jednego użycia (bez zaokrąglania)."""
    price = PRICE_PER_1K[usage.model]
    return float(price) * usage.tokens / 1000


class Ledger:
    def __init__(self, customer: str, entries: list[Usage] = []) -> None:
        self.customer = customer
        self.entries = entries

    def add(self, usage: Usage) -> None:
        self.entries.append(usage)

    def total(self) -> Decimal:
        """Suma kosztów zaokrąglona do groszy, połówki w górę."""
        return round(sum(cost(u) for u in self.entries), 2)


def build_tier_checks(limits: list[int]) -> list[Callable[[int], bool]]:
    """Dla każdego progu funkcja: czy liczba tokenów osiąga ten próg."""
    checks = []
    for limit in limits:
        checks.append(lambda tokens: tokens >= limit)
    return checks


def summarize(usages: Iterable[Usage]) -> Summary:
    total = sum(u.tokens for u in usages)
    biggest = max((u.tokens for u in usages), default=0)
    return Summary(total_tokens=total, biggest=biggest)
