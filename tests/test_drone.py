"""The drone: an eval the player can learn from, a release gate they cannot tune to, and paid live flights."""

import pytest

from quest import city, drone, game
from quest.game import Game, LevelSave, Refused

START, SOLUTION = drone._code("code.py"), drone._code("solution.py")
ONLY_CAPACITY = START.replace("    if not parcels:", "    if see['carrying'] == 2 or not parcels:")


@pytest.fixture(autouse=True)
def city_runs(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")
    Game(city={k: LevelSave(stars=1) for k in city.load_hacks()}).store()


def test_quality_gate():
    assert drone.check_drone() is None


def test_drone_waits_until_the_whole_city_runs():
    Game().store()
    assert not drone.view()["open"]
    with pytest.raises(Refused):
        drone.evaluate(SOLUTION)


def test_each_rule_raises_the_score_and_the_tip_names_the_next_one():
    first, second = drone.evaluate(START), drone.evaluate(ONLY_CAPACITY)
    assert first["score"] < second["score"] < second["total"]
    assert (first["failed"], second["failed"]) == ("load", "trap")
    assert drone.view()["versions"] == [first["score"], second["score"]]


def test_player_error_points_at_the_line_and_is_not_a_version():
    result = drone.evaluate("def step(see):\n    return see['baza']")
    assert result["error"]["line"] == 2
    assert drone.evaluate("def step(see)\n    pass")["error"]["line"] == 1
    assert not drone.view()["versions"]


def test_agent_that_never_ends_is_stopped():
    assert "pętl" in drone.evaluate("def step(see):\n    return {'tool': 'dance'}")["cases"][0]["why"]


def test_release_hides_the_test_set_and_pays_once_per_star():
    weak = drone.release(ONLY_CAPACITY)
    assert not weak["released"] and "cases" not in weak and not weak["coins"]
    assert drone.release(SOLUTION)["coins"] == 3 * drone.PRIZE
    assert drone.release(SOLUTION)["coins"] == 0


def test_failed_release_leaves_the_flying_version_alone():
    drone.release(SOLUTION)
    drone.release(START)
    assert Game.load().drone.released == SOLUTION


def test_live_flight_is_paid_and_then_rests():
    with pytest.raises(Refused):
        drone.patrol()
    drone.release(SOLUTION)
    before = Game.load().coins
    flight = drone.patrol()
    assert flight["passed"] and flight["coins"] > 0
    assert Game.load().coins >= before + flight["coins"]
    assert drone.view()["flights"] == [True]
    with pytest.raises(Refused):
        drone.patrol()
