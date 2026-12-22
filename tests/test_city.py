"""The city: a dry run shows only some cases, a deploy decides, and every hack has a place on the map."""

import re

import pytest

from quest import city, game
from quest.game import Game, Refused
from quest.missions import ROOT

HACKS = city.load_hacks()
GATE, LIGHTS, DRONES = list(HACKS)[:3]


@pytest.fixture(autouse=True)
def fresh_save(tmp_path, monkeypatch):
    monkeypatch.setattr(game, "SAVE", tmp_path / "game.json")
    monkeypatch.setattr(game.state, "STATE", tmp_path)
    monkeypatch.setattr(game.state, "TELEMETRY", tmp_path / "telemetry.jsonl")


def test_every_hack_passes_the_quality_gate():
    assert {k: city.check_hack(h) for k, h in HACKS.items()} == dict.fromkeys(HACKS)


def test_code_can_pass_the_dry_run_and_still_fail_in_production():
    code = HACKS[GATE].code.replace("plate in", "plate.upper() in")
    assert city.dry_run(GATE, code)["passed"]
    result = city.deploy(GATE, code)
    assert not result["passed"] and result["coins"] == 0
    assert city.view()["current"] == GATE


def test_deploy_pays_once_and_opens_the_next_hack():
    with pytest.raises(Refused):
        city.dry_run(LIGHTS, HACKS[LIGHTS].solution)
    assert city.deploy(GATE, HACKS[GATE].solution)["coins"] == city.PRIZE
    assert city.deploy(GATE, HACKS[GATE].solution)["coins"] == 0
    assert city.view()["current"] == LIGHTS


def test_peeking_halves_the_prize():
    assert city.hint(GATE, 2)["solution"]
    assert city.deploy(GATE, HACKS[GATE].solution)["coins"] == city.PRIZE // 2


def test_later_hacks_stay_hidden():
    later = city.view()["hacks"][1:]
    assert later and all("code" not in h and "call" not in h for h in later)


def test_patrol_never_takes_more_than_there_is():
    save = Game.load()
    save.coins = 20
    save.store()
    assert city.caught()["coins"] == -20
    assert city.view()["coins"] == 0


def test_a_cassette_pays_once():
    assert city.cassette(3)["coins"] == city.CASSETTE_PRIZE
    for number in (3, -1, city.CASSETTES):
        with pytest.raises(Refused):
            city.cassette(number)


def test_every_hack_and_cassette_has_a_place_on_the_map():
    script = (ROOT / "quest/web/city.js").read_text()
    assert script.count("{ phone: at(") == len(HACKS)
    tapes = re.search(r"const TAPES = \[(.*?)\]\.map", script).group(1)
    assert tapes.count("[") == city.CASSETTES
