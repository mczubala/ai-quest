"""TokenTill billing. Teraz pani Halina płaci tylko za swoje „cześć”."""

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from functools import partial

PRICE_PER_1K = {
    "haiku": Decimal("0.001"),
    "sonnet": Decimal("0.003"),
    "opus": Decimal("0.015"),
}
CENT = Decimal("0.01")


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
    """Dokładny koszt jednego użycia (bez zaokrąglania). Decimal * int zostaje Decimalem."""
    try:
        price = PRICE_PER_1K[usage.model]
    except KeyError:
        raise ValueError(f"unknown model: {usage.model!r}") from None
    return price * usage.tokens / 1000


class Ledger:
    # `None` jako wartownik: każda instancja dostaje własną listę.
    # Kopiujemy też listę podaną z zewnątrz, żeby nie dzielić jej z wywołującym.
    def __init__(self, customer: str, entries: list[Usage] | None = None) -> None:
        self.customer = customer
        self.entries = list(entries) if entries is not None else []

    def add(self, usage: Usage) -> None:
        self.entries.append(usage)

    def total(self) -> Decimal:
        """Suma kosztów zaokrąglona do groszy, połówki w górę. Zaokrąglamy raz, na końcu."""
        exact = sum((cost(u) for u in self.entries), start=Decimal(0))
        return exact.quantize(CENT, rounding=ROUND_HALF_UP)


def _reaches(tokens: int, *, limit: int) -> bool:
    return tokens >= limit


def build_tier_checks(limits: list[int]) -> list[Callable[[int], bool]]:
    """Dla każdego progu funkcja: czy liczba tokenów osiąga ten próg.

    `partial` zamraża wartość `limit` w chwili tworzenia. Lambda w pętli łapałaby zmienną
    i po pętli każda widziałaby ostatni próg.
    """
    return [partial(_reaches, limit=limit) for limit in limits]


def summarize(usages: Iterable[Usage]) -> Summary:
    """Jedno przejście: działa i dla listy, i dla generatora."""
    total = biggest = 0
    for usage in usages:
        total += usage.tokens
        biggest = max(biggest, usage.tokens)
    return Summary(total_tokens=total, biggest=biggest)
