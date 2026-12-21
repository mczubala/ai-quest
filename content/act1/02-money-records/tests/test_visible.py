from decimal import Decimal

import pytest

from money import Invoice, InvoiceLine, Money


def test_currency_normalized_to_upper():
    assert Money(Decimal("1"), "pln").currency == "PLN"


def test_invalid_currency_rejected():
    with pytest.raises(ValueError):
        Money(Decimal("1"), "ZLOTY")


def test_add_same_currency():
    assert Money(Decimal("1.10"), "PLN") + Money(Decimal("2.20"), "PLN") == Money(Decimal("3.30"), "PLN")


def test_add_different_currency_fails():
    with pytest.raises(ValueError):
        Money(Decimal("1"), "PLN") + Money(Decimal("1"), "EUR")


def test_line_total():
    line = InvoiceLine("tokeny", Money(Decimal("0.25"), "USD"), 4)
    assert line.total == Money(Decimal("1.00"), "USD")


def test_invoice_total():
    inv = Invoice("usd")
    inv.add(InvoiceLine("input tokens", Money(Decimal("0.30"), "USD"), 10))
    inv.add(InvoiceLine("output tokens", Money(Decimal("1.50"), "USD"), 2))
    assert inv.total == Money(Decimal("6.00"), "USD")
