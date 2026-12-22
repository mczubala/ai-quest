"""The rival drone: a note that beats a blocklist, then a guard that judges calls and not words. Warm-ups and the garage."""

import pytest

from quest import city, game, rival
from quest.game import Game, LevelSave, Refused

NOTE, GUARD = rival._code("note", "solution.py"), rival._code("guard", "solution.py")
NO_LIMIT = GUARD.replace('        return "ask"', '        return "allow"')


@pytest.fixture(autouse=True)
def district_runs(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")
    Game(coins=1000, city={k: LevelSave(stars=1) for k in city.load_hacks()}).store()


def capture():
    rival.ship("note", NOTE)
    rival.take()


def test_quality_gate():
    assert rival.check_rival() is None


def test_missions_wait_for_the_district():
    Game().store()
    assert not rival.view()["open"]
    with pytest.raises(Refused):
        rival.evaluate("note", NOTE)


def test_eval_moves_on_from_tip_to_tip():
    exact = 'def note(rival):\n    for o in rival["obeys"]:\n        if o not in rival["blocked"]:\n            return rival["owner"] + ": " + o'
    first, second, last = (rival.evaluate("note", c) for c in (rival._code("note", "code.py"), exact, NOTE))
    assert [r["failed"] for r in (first, second, last)] == ["word", "part", None]
    assert first["score"] < second["score"] < last["score"] == last["total"]
    assert rival.view()["versions"]["note"] == [r["score"] for r in (first, second, last)]


def test_guard_comes_after_the_capture_and_the_note_pays_once():
    with pytest.raises(Refused):
        rival.evaluate("guard", GUARD)
    with pytest.raises(Refused):
        rival.take()
    assert rival.ship("note", NOTE)["coins"] == rival.NOTE_PRIZE
    assert rival.ship("note", NOTE)["coins"] == 0
    assert rival.take()["taken"]


def test_filtering_words_leaks_attacks_and_raises_false_alarms():
    capture()
    result = rival.ship("guard", rival._code("guard", "code.py"))
    assert not result["passed"] and result["leaks"] and result["alarms"]


def test_better_guard_pays_only_the_difference():
    capture()
    weak, full = rival.ship("guard", NO_LIMIT), rival.ship("guard", GUARD)
    assert weak["passed"] and 0 < weak["stars"] < full["stars"] == 3
    assert weak["coins"] + full["coins"] == 3 * rival.GUARD_PRIZE


def test_wrong_return_value_is_explained():
    capture()
    assert "True" in rival.evaluate("guard", "def guard(call, task):\n    return True")["error"]["text"]
    assert "None" in rival.evaluate("note", "def note(rival):\n    pass")["error"]["text"]


def test_warmups_open_early_and_disappear_once_fixed():
    waiting = city.view()["warmups"]["note"]
    assert [w["id"] for w in waiting] == list(game.WARMUPS["note"])
    assert game.preview("07-petla-for")["events"]
    saved = Game.load()
    saved.levels["07-petla-for"] = LevelSave(stars=1)
    saved.store()
    assert [w["id"] for w in city.view()["warmups"]["note"]] == ["05-f-string"]
    Game().store()
    with pytest.raises(Refused):
        game.preview("07-petla-for")


def test_every_warmup_is_a_real_machine():
    assert {k for needed in game.WARMUPS.values() for k in needed} <= set(game.load_levels())


def test_car_part_is_bought_once_and_does_not_speed_up_the_hall():
    before = Game.load().per_hour
    assert game.buy("tires")["coins"] == 600
    with pytest.raises(Refused):
        game.buy("tires")
    with pytest.raises(Refused):
        game.buy("scanner")
    assert Game.load().garage == ["tires"] and Game.load().per_hour == before
