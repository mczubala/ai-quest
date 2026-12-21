from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str

    def __add__(self, other: "Money") -> "Money":
        raise NotImplementedError

    def times(self, factor: Decimal | int) -> "Money":
        raise NotImplementedError


@dataclass(frozen=True)
class InvoiceLine:
    description: str
    unit_price: Money
    quantity: int

    @property
    def total(self) -> Money:
        raise NotImplementedError


class Invoice:
    def __init__(self, currency: str) -> None:
        raise NotImplementedError

    @property
    def lines(self) -> Sequence[InvoiceLine]:
        raise NotImplementedError

    def add(self, line: InvoiceLine) -> None:
        raise NotImplementedError

    @property
    def total(self) -> Money:
        raise NotImplementedError
