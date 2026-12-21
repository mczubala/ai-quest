from decimal import Decimal

import pytest

from billing import Ledger, Usage, cost, summarize


def test_unknown_model_is_value_error_with_name():
    with pytest.raises(ValueError, match="gpt-9"):
        cost(Usage("c", "gpt-9", 10))


def test_empty_ledger_total_is_zero_decimal():
    total = Ledger("nikt").total()
    assert isinstance(total, Decimal)
    assert total == Decimal("0.00")


def test_cost_is_exact_decimal():
    assert cost(Usage("c", "sonnet", 500)) == Decimal("0.0015")


def test_summarize_empty_and_total():
    assert summarize([]).total_tokens == 0
    assert summarize([]).biggest == 0
    assert summarize(iter([Usage("c", "haiku", 5), Usage("c", "haiku", 7)])).total_tokens == 12


def test_ledger_does_not_alias_callers_list():
    shared = [Usage("a", "haiku", 1)]
    ledger = Ledger("a", shared)
    ledger.add(Usage("a", "haiku", 2))
    assert len(shared) == 1, "Ledger nie powinien dopisywać do listy, którą dostał z zewnątrz"
