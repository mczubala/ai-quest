import dataclasses
from decimal import Decimal

import pytest

from money import Invoice, InvoiceLine, Money


def test_money_is_immutable():
    with pytest.raises(dataclasses.FrozenInstanceError):
        Money(Decimal("1"), "PLN").amount = Decimal("2")


def test_add_returns_new_object():
    a = Money(Decimal("1"), "PLN")
    b = a + Money(Decimal("1"), "PLN")
    assert a.amount == Decimal("1") and b.amount == Decimal("2")


def test_bankers_rounding():
    assert Money(Decimal("0.125"), "PLN").times(1).amount == Decimal("0.12")
    assert Money(Decimal("0.135"), "PLN").times(1).amount == Decimal("0.14")


def test_empty_invoice_total_is_zero_in_invoice_currency():
    assert Invoice("eur").total == Money(Decimal("0"), "EUR")


def test_invoice_rejects_other_currency():
    inv = Invoice("PLN")
    with pytest.raises(ValueError):
        inv.add(InvoiceLine("x", Money(Decimal("1"), "EUR"), 1))


def test_lines_cannot_be_mutated_from_outside():
    inv = Invoice("PLN")
    inv.add(InvoiceLine("x", Money(Decimal("1"), "PLN"), 1))
    try:
        inv.lines.append(InvoiceLine("hack", Money(Decimal("999"), "PLN"), 1))  # type: ignore[attr-defined]
    except AttributeError:
        pass
    assert len(inv.lines) == 1
