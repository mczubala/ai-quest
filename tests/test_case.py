"""The interrogation: retrieval measured by an eval, answers that do not admit to guessing, and one right accusation."""

import pytest

from quest import case, city, game
from quest.game import Game, LevelSave, Refused

START, SOLUTION = case._code("code.py"), case._code("solution.py")
SENTENCES = """def search(question, docs):
    chunks = []
    for d in docs:
        chunks += d["text"].split(". ")
    return sorted(chunks, key=lambda c: similar(question, c), reverse=True)[:3]"""


@pytest.fixture(autouse=True)
def evidence_collected(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")
    Game(coins=100, city={k: LevelSave(stars=1) for k in city.load_hacks()}).store()
    case.start()
    for i in range(len(case.evidence())):
        case.pick(i)


def test_quality_gate():
    assert case.check_case() is None


def test_evidence_is_readable_only_after_it_was_found():
    saved = Game.load()
    saved.case.found = [0]
    saved.store()
    shown = case.view()["evidence"]
    assert "text" in shown[0] and "text" not in shown[1]
    with pytest.raises(Refused):
        case.evaluate(SOLUTION)


def test_better_retrieval_scores_higher_and_the_tip_moves_on():
    first, second, last = case.evaluate(START), case.evaluate(SENTENCES), case.evaluate(SOLUTION)
    assert first["score"] < second["score"] < last["score"] == last["total"]
    assert (first["failed"], second["failed"], last["failed"]) == ("rank", "old", None)
    assert case.view()["versions"] == [first["score"], second["score"], last["score"]]


def test_player_may_clean_the_text_their_own_way():
    code = SOLUTION.replace("reverse=True)[:3]", "reverse=True)[:3]\n").replace("return sorted(", "best = sorted(") + "\n    return (c.upper() for c in best)"
    result = case.evaluate(code)
    assert result["score"] == result["total"], result["error"]


def test_wrong_return_type_and_error_are_explained():
    assert "listę stringów" in case.evaluate("def search(question, docs):\n    return docs")["error"]["text"]
    assert case.evaluate("def search(question, docs):\n    return docs[0]['tekst']")["error"]["line"] == 2
    assert not case.view()["versions"]


def test_interrogation_never_says_which_answers_are_made_up():
    result = case.interrogate(START)
    assert result["score"] is None and all(set(a) == {"ask", "answer", "context", "sources"} for a in result["answers"])
    assert result["answers"] != case.interrogate(SOLUTION)["answers"]


def test_accusation_needs_an_interrogation_and_a_mistake_costs_a_new_one():
    with pytest.raises(Refused):
        case.accuse(case.CULPRIT)
    case.interrogate(SOLUTION)
    wrong = case.accuse("Wrona")
    assert not wrong["right"] and wrong["coins"] == -case.PENALTY
    with pytest.raises(Refused):
        case.accuse(case.CULPRIT)
    case.interrogate(SOLUTION)
    right = case.accuse(case.CULPRIT)
    assert right["right"] and right["stars"] == 3 and right["coins"] == 3 * case.PRIZE // 2


def test_closed_case_pays_only_for_better_retrieval():
    case.interrogate(START)
    assert case.accuse(case.CULPRIT)["stars"] == 1
    assert case.interrogate(SOLUTION)["coins"] == 2 * case.PRIZE
    assert case.interrogate(SOLUTION)["coins"] == 0
