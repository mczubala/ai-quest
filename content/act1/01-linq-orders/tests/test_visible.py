from decimal import Decimal

from orders import Order, count_by_status, top_customers, total_by_customer

ORDERS = [
    Order("1", "ala", Decimal("10.50"), "paid"),
    Order("2", "ola", Decimal("99.99"), "paid"),
    Order("3", "ala", Decimal("5.00"), "shipped"),
    Order("4", "ela", Decimal("1000"), "cancelled"),
]


def test_total_skips_cancelled():
    assert total_by_customer(ORDERS) == {"ala": Decimal("15.50"), "ola": Decimal("99.99")}


def test_top_customers_by_amount():
    assert top_customers(ORDERS, 1) == ["ola"]


def test_count_by_status():
    assert count_by_status(ORDERS) == {"paid": 2, "shipped": 1, "cancelled": 1}


def test_order_is_immutable():
    import dataclasses

    import pytest

    with pytest.raises(dataclasses.FrozenInstanceError):
        ORDERS[0].amount = Decimal("0")
