from decimal import Decimal

from orders import Order, count_by_status, top_customers, total_by_customer


def test_works_with_generator():
    orders = (Order(str(i), "c", Decimal("1"), "paid") for i in range(3))
    assert total_by_customer(orders) == {"c": Decimal("3")}


def test_tie_broken_alphabetically():
    orders = [Order("1", "zenek", Decimal("5"), "paid"), Order("2", "adam", Decimal("5"), "paid")]
    assert top_customers(orders, 2) == ["adam", "zenek"]


def test_top_more_than_available():
    assert top_customers([Order("1", "a", Decimal("1"), "paid")], 10) == ["a"]


def test_empty_input():
    assert total_by_customer([]) == {}
    assert count_by_status([]) == {}
    assert top_customers([], 3) == []


def test_returns_plain_dict():
    result = total_by_customer([Order("1", "a", Decimal("1"), "paid")])
    assert type(result) is dict
