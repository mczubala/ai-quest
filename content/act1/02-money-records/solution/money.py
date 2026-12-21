from collections.abc import Sequence
from dataclasses import dataclass, replace
from decimal import ROUND_HALF_EVEN, Decimal

CENT = Decimal("0.01")


class CurrencyMismatch(ValueError):
    pass


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str

    def __post_init__(self) -> None:
        if len(self.currency) != 3:
            raise ValueError("Currency must be ISO code")
        object.__setattr__(self, "currency", self.currency.upper())

    def __add__(self, other: "Money") -> "Money":
        if self.currency != other.currency:
            raise CurrencyMismatch(f"{self.currency} != {other.currency}")
        return replace(self, amount=self.amount + other.amount)

    def times(self, factor: Decimal | int) -> "Money":
        return replace(self, amount=(self.amount * factor).quantize(CENT, rounding=ROUND_HALF_EVEN))


@dataclass(frozen=True)
class InvoiceLine:
    description: str
    unit_price: Money
    quantity: int

    @property
    def total(self) -> Money:
        return self.unit_price.times(self.quantity)


class Invoice:
    def __init__(self, currency: str) -> None:
        self.currency = currency.upper()
        self._lines: list[InvoiceLine] = []

    @property
    def lines(self) -> Sequence[InvoiceLine]:
        return tuple(self._lines)

    def add(self, line: InvoiceLine) -> None:
        if line.unit_price.currency != self.currency:
            raise CurrencyMismatch(f"Invoice is in {self.currency}")
        self._lines.append(line)

    @property
    def total(self) -> Money:
        return sum((line.total for line in self._lines), Money(Decimal("0"), self.currency))
