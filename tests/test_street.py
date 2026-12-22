"""Terminals and the console: the player's code works on street data and can only ask for things by name."""

import re

import pytest

from quest import game, street
from quest.game import Game, Refused
from quest.missions import ROOT

TASKS = street.load_tasks()
FIRST = TASKS["01-filtr"]


@pytest.fixture(autouse=True)
def fresh_save(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")


@pytest.mark.parametrize("task", TASKS.values(), ids=TASKS)
def test_every_task_passes_the_quality_gate(task):
    assert street.check_task(task) is None


def test_an_answer_typed_in_by_hand_does_not_count():
    world = {"cars": [{"id": "car:1", "speed": 0}, {"id": "car:2", "speed": 9}], "people": [], "cassettes": [], "replies": []}
    result = street.attempt(FIRST.id, "mark(cars[0])", world)
    assert result["actions"] == [["mark", "car:1"]]
    assert not result["passed"] and "innej ulicy" in result["verdict"]


def test_solving_pays_once():
    world = street.other_street(4)
    assert street.attempt(FIRST.id, FIRST.solution, world)["coins"] == street.PRIZE
    assert street.attempt(FIRST.id, FIRST.solution, world)["coins"] == 0


def test_nothing_to_find_on_the_street_is_not_held_against_the_player():
    empty = {"cars": [], "people": [], "cassettes": [], "replies": []}
    assert street.attempt("02-najblizsza-kaseta", TASKS["02-najblizsza-kaseta"].solution, empty)["passed"] is False
    assert street.judge(TASKS["02-najblizsza-kaseta"], "if cassettes:\n    mark(min(cassettes, key=lambda k: k['distance']))", empty)["passed"]


def test_script_uses_only_unlocked_tools_and_is_saved_when_it_runs():
    world = street.other_street()
    locked = street.script("stop(cars)", world)
    assert "terminal" in locked["error"]["text"] and not Game.load().street_script
    street.attempt("05-top-k", TASKS["05-top-k"].solution, world)
    assert len(street.script("stop(cars)", world)["actions"]) == 12
    assert street.view()["script"] == "stop(cars)"


def test_endless_loop_and_wrong_target_are_explained():
    assert "zawiesił" in street.run({}, "while True: pass", ["mark"])["error"]["text"]
    assert "mark przyjmuje" in street.run({}, "mark(5)", ["mark"])["error"]["text"]


def test_unknown_task_is_refused():
    with pytest.raises(Refused):
        street.attempt("99-nic", "", {})


def test_every_task_has_a_place_on_the_map():
    script = (ROOT / "quest/web/city.js").read_text()
    spots = re.search(r"const SPOTS = \[(.*?)\]\.map", script).group(1)
    assert len(TASKS) <= spots.count("[")
