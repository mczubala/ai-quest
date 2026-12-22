import pytest

from ora.verdict import parse_verdict


@pytest.mark.parametrize("fraud", ["0", "0.92", "1"])
def test_good_answers(fraud):
    verdict = parse_verdict(f'{{"document": 1, "fraud": {fraud}}}')
    assert verdict is not None and verdict.fraud == float(fraud), f"Dobra odpowiedź z fraud = {fraud} została odrzucona."


@pytest.mark.parametrize("answer", ['{"document": 3, "fraud": "wysoki"}', '{"document": 4, "fraud": 17}',
                                    '{"document": 5, "fraud": -1}', '{"document": 6}', "Przykro mi, nie mogę pomóc."])
def test_bad_answers(answer):
    try:
        verdict = parse_verdict(answer)
    except Exception as exc:
        pytest.fail(f"Odpowiedź {answer} nadal wywraca program: {type(exc).__name__}")
    assert verdict is None, f"Zła odpowiedź przeszła: {answer}"
