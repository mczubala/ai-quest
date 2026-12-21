from decimal import Decimal

from billing import Ledger, Usage, build_tier_checks, summarize


def test_ledgers_do_not_share_entries():
    halina = Ledger("storczyk")
    corp = Ledger("megacorp")
    corp.add(Usage("megacorp", "opus", 1_000_000))
    assert halina.entries == []


def test_total_is_decimal_rounded_half_up():
    ledger = Ledger("storczyk")
    ledger.add(Usage("storczyk", "opus", 1000))  # 0.015
    ledger.add(Usage("storczyk", "haiku", 10_000))  # 0.010
    total = ledger.total()
    assert isinstance(total, Decimal)
    assert total == Decimal("0.03"), "0.025 zaokrąglamy w górę od połowy"


def test_each_tier_check_uses_its_own_limit():
    reaches_100, reaches_1000 = build_tier_checks([100, 1000])
    assert reaches_100(500) is True
    assert reaches_1000(500) is False


def test_summarize_works_with_generator():
    usages = (Usage("c", "haiku", n) for n in [10, 70, 20])
    assert summarize(usages).biggest == 70
