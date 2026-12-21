from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class Order:
    id: str
    customer: str
    amount: Decimal
    status: str


def total_by_customer(orders: Iterable[Order]) -> dict[str, Decimal]:
    raise NotImplementedError


def top_customers(orders: Iterable[Order], n: int) -> list[str]:
    raise NotImplementedError


def count_by_status(orders: Iterable[Order]) -> dict[str, int]:
    raise NotImplementedError
