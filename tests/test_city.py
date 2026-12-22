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


def test_outages_wait_for_all_hacks_and_repair_the_players_own_code():
    outages = city.load_outages()
    first = next(iter(outages.values()))
    assert city.view()["outage"] is None
    for key, hack in HACKS.items():
        city.deploy(key, hack.solution + "\n# mine\n")
    broken = city.view()["outage"]
    assert broken["id"] == first.id and broken["code"].endswith("# mine\n")
    assert not city.deploy(first.id, broken["code"])["passed"]
    assert city.deploy(first.id, first.solution)["coins"] == city.OUTAGE_PRIZE
    later = next(o for o in outages.values() if o.hack != first.hack)
    assert city.view()["outage"]["id"] == later.id
    assert Game.load().city[first.hack].code == first.solution


def test_every_outage_passes_the_quality_gate():
    outages = city.load_outages()
    assert {k: city.check_outage(o) for k, o in outages.items()} == dict.fromkeys(outages)


def test_courier_keeps_the_best_streak():
    assert [city.delivery(n)["coins"] for n in (0, 4, 1, 50)] == [20, 60, 30, 70]
    assert city.view()["courier_best"] == 51


def test_player_sees_input_output_and_expected_results_before_the_first_try():
    first = city.view()["hacks"][0]
    assert first["gets"] and first["gives"]
    assert len(first["wanted"]) == first["samples"]
    assert {case["expected"] for case in first["wanted"]} <= set(first["bins"])


def test_every_hack_and_cassette_has_a_place_on_the_map():
    script = (ROOT / "quest/web/city.js").read_text()
    assert script.count("{ phone: at(") == len(HACKS)
    tapes = re.search(r"const TAPES = \[(.*?)\]\.map", script).group(1)
    assert tapes.count("[") == city.CASSETTES


def test_the_page_loads_every_script_it_has():
    page = (ROOT / "quest/web/index.html").read_text()
    for script in (ROOT / "quest/web").glob("*.js"):
        assert f'src="/{script.name}"' in page, script.name


def test_page_waits_for_the_answer_and_not_for_the_condition():
    """`await a ? f() : g()` hands over a promise. That is how the hint button once broke."""
    for script in (ROOT / "quest/web").glob("*.js"):
        assert not re.search(r"await [\w.]+ \?[^?.]", script.read_text()), script.name
