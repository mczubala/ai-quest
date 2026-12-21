from collections import Counter, defaultdict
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
    totals: defaultdict[str, Decimal] = defaultdict(Decimal)
    for order in orders:
        if order.status != "cancelled":
            totals[order.customer] += order.amount
    return dict(totals)


def top_customers(orders: Iterable[Order], n: int) -> list[str]:
    ranked = sorted(total_by_customer(orders).items(), key=lambda kv: (-kv[1], kv[0]))
    return [customer for customer, _ in ranked[:n]]


def count_by_status(orders: Iterable[Order]) -> dict[str, int]:
    return dict(Counter(order.status for order in orders))
